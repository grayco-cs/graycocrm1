/* netlify/functions/_lib/claimmail.js — patch CLAIMSMAIL (owner 12/24): no e-mail to claims@ is ever lost.

   Every e-mail gets ITS OWN ROW the moment it arrives, before anything else happens ("cmail:<id>" in the guard's private table
   gc_guard_kv; gc_kv until docs/mailguard.sql has run). A row is one insert, so any number of e-mails at the same moment cannot
   overwrite each other. The row is the receipt and the log:
       { id: the mail service's id, at, st, what, claimId, itemId, tries, open }
     st    received → saved | held (new sender, not confirmed, paused …) | auto (automatic reply) | own (our own copy) | duplicate | failed
     open  work is still to do. While it is open the row also carries the envelope (evt) and the finished inbox item (item), so the work
           can be done again; both are taken out when it closes: the log keeps ids, times and what happened — never a name, subject or text.
   The page's list (gc_kv gc_claim_inbox) and the claims (gc_kv gc_claims) are written with compare-and-set. Whoever writes puts EVERY
   waiting row in, so a burst settles after a few writes. A computer that saves its older copy of the list over ours in the same second
   is healed: the row stays open until the item is seen in the list again, some minutes later.
   sweep() (claim-mail-scheduled.js, every 5 minutes) finishes what a crash, a busy database or a slow mail service left open.
   Nothing here sends anything to anyone outside GrayCo. */
'use strict';
const crypto = require('crypto');
const MG = require('./mailguard.js');
const K_LIST = 'gc_claim_inbox', PRE = 'cmail:', MID = 'cmid:', KEEP_DONE = 300, KEEP_WAIT = 1500, LOCK_MS = 14 * 60e3, SETTLE_MS = 8 * 60e3, MAX_TRIES = 12;
const s = v => v == null ? '' : String(v).trim(), low = v => s(v).toLowerCase(), arr = v => Array.isArray(v) ? v : [];
const TJ = require('./tpajobs.js');   /* patch TPAJOBS */
const D = { now: () => Date.now(), wait: ms => new Promise(r => setTimeout(r, ms)), push: (to, p, o) => require('./staffpush.js').send(to, p, o) };   /* tests swap it */
const iso = ms => new Date(ms == null ? D.now() : ms).toISOString();
const sha = v => crypto.createHash('sha256').update(String(v)).digest('hex');
const jitter = i => D.wait(20 + Math.floor(Math.random() * Math.min(1200, 60 * (i + 1))));
const sb = (p, o) => MG.D.sb(p, o);
const enc = encodeURIComponent;

/* ── rows ── */
async function insert(key, value){   /* true = made · false = it was there already · throws when the database did not answer */
  const T = await MG.D.table(), r = await sb(T, { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key, value, updated_at: iso() }) });
  if (r.ok) return true; if (r.status === 409) return false; throw new Error('row not saved (' + r.status + ')');
}
async function readKv(T, key){
  const r = await sb(T + '?select=value,updated_at&key=eq.' + enc(key)); if (!r.ok) throw new Error('read ' + r.status);
  const rows = await r.json(), row = Array.isArray(rows) ? rows[0] : null; if (!Array.isArray(rows)) throw new Error('read: no rows');
  let v = row ? row.value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return { exists: !!row, v, at: row ? s(row.updated_at) : '' };
}
async function writeKv(T, key, cur, value){   /* true = written; false = somebody was first */
  if (!cur.exists) { const r = await sb(T, { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key, value, updated_at: iso() }) }); if (r.ok) return true; if (r.status === 409) return false; throw new Error('write ' + r.status); }
  let at = iso(); if (at === cur.at) at = iso(D.now() + 1);
  const r = await sb(T + '?key=eq.' + enc(key) + '&updated_at=eq.' + enc(cur.at), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value, updated_at: at }) });
  if (!r.ok) throw new Error('write ' + r.status); const rows = await r.json().catch(() => []); return Array.isArray(rows) && rows.length === 1;
}
/* read → change → write, again and again until nobody was in between. change(v) → the new value, or undefined = nothing to do */
async function change(T, key, fn, tries){
  let err = null;
  for (let i = 0; i < (tries || 40); i++) {
    try { const cur = await readKv(T, key), next = await fn(cur.v == null ? null : JSON.parse(JSON.stringify(cur.v)), cur); if (next === undefined) return { ok: true, unchanged: true, value: cur.v }; if (await writeKv(T, key, cur, next)) return { ok: true, value: next }; err = null; }
    catch (e) { err = e; if (i > 6) break; }
    await jitter(i);
  }
  return { ok: false, why: err ? s(err.message) : 'busy' };
}
async function setRow(key, patch){ const T = await MG.D.table(); return change(T, key, v => { if (!v) return undefined; const n = Object.assign(v, typeof patch === 'function' ? patch(v) : patch); Object.keys(n).forEach(k => { if (n[k] === undefined) delete n[k]; }); return n; }); }
async function row(key){ return (await readKv(await MG.D.table(), key)).v; }
/* the rows that still have work to do, oldest first. need = 'merged' / 'filed': only those not in the list / not on their claim yet (at most 400) */
async function openRows(need){
  const out = [];
  try { const T = await MG.D.table(); for (let off = 0; off < 5000; off += 400) { const r = await sb(T + '?select=key,value&key=like.' + enc(PRE + '*') + '&value-%3E%3Eopen=eq.true' + (need ? '&value-%3E%3E' + need + '=is.null' : '') + '&order=key.asc&limit=400&offset=' + off); if (!r.ok) break;
    const rows = arr(await r.json()); rows.filter(x => x && x.value && x.value.open === true && s(x.key).indexOf(PRE) === 0).forEach(x => out.push(Object.assign({ key: x.key }, x.value))); if (need || rows.length < 400) break; } } catch (e) {}
  return out.sort((a, b) => s(a.at) < s(b.at) ? -1 : 1);
}

/* ── 1. the receipt ── */
function eventKey(d){ d = d || {}; return PRE + sha(s(d.email_id || d.emailId || d.id) || [s(typeof d.from === 'object' ? JSON.stringify(d.from) : d.from), s(d.subject), s(d.created_at), s(d.text).slice(0, 500)].join('|')).slice(0, 32); }
function envelope(d){ return { email_id: s(d.email_id || d.emailId || d.id), from: d.from, to: d.to, cc: d.cc, subject: s(d.subject).slice(0, 300), created_at: s(d.created_at), message_id: s(d.message_id).slice(0, 400), reply_to: d.reply_to || undefined }; }
/* → { key, v (the row), fresh } ; throws when it could not be saved (then the caller answers "not saved, send it again") */
async function receive(evt){
  const d = (evt && (evt.data || evt)) || {}, key = eventKey(d), v = { id: s(d.email_id || d.emailId || d.id), at: iso(), st: 'received', what: '', tries: 0, open: true, evt: envelope(d) };
  let last = null;
  for (let i = 0; i < 4; i++) { try { if (await insert(key, v)) return { key, v, fresh: true }; const have = await row(key); if (have) return { key, v: have, fresh: false }; } catch (e) { last = e; } await jitter(i); }
  throw last || new Error('row not saved');
}
/* one worker at a time; a worker that died gives the lock up after 14 minutes */
async function lock(key, reopen){
  const T = await MG.D.table(), me = crypto.randomBytes(6).toString('hex'); let got = false, v0 = null;
  const r = await change(T, key, v => { got = false; if (!v) return undefined; v0 = v; if (!v.open && !reopen) return undefined; if (v.lock && v.lock.by !== me && D.now() - Date.parse(v.lock.at) < LOCK_MS) return undefined; got = true; return Object.assign(v, { open: true, tries: (v.tries || 0) + 1, lock: { by: me, at: iso() } }); });
  return { got: r.ok && got, v: v0, busy: !r.ok };
}
async function close(key, st, what, extra){ return setRow(key, Object.assign({ st, what: s(what).slice(0, 80), open: false, done: iso(), lock: undefined, evt: undefined, item: undefined, merged: undefined, filed: undefined }, extra || {})); }
async function release(key, what){ return setRow(key, { lock: undefined, what: s(what).slice(0, 80) }); }

/* ── 2. the same message twice ── the mail service can deliver one e-mail under two ids: the Message-ID (or, without one, the
   sent time) AND the sender AND the text AND every real file must be the same. The same id with other words is another e-mail. → '' (first) or the key of the row that has it */
function messageKey(mail){
  const from = low(mail && mail.from && mail.from.email), mid = low(mail && mail.messageId).replace(/^<+|>+$/g, ''), body = s(mail.subject) + '|' + s(mail.text).replace(/\s+/g, ' ');
  const files = arr(mail.files).filter(f => !(/^image\//.test(s(f.type)) && (f.size || 0) < 40000)).map(f => s(f.name) + ':' + (f.buf ? sha(f.buf) : f.size)).concat(arr(mail.skipped).map(f => s(f.name))).sort().join('|');   /* a signature picture never counts */
  return MID + sha((mid ? 'm|' + mid : 't|' + (s((mail.headers || {}).date) || s(mail.date))) + '|' + from + '|' + body + '|' + files).slice(0, 32);
}
async function firstOf(mail, key){
  const k = messageKey(mail), T = await MG.D.table(); let other = '';
  const r = await change(T, k, async v => { other = ''; if (v && v.row && v.row !== key) { let o = null; o = await row(v.row); if (o && o.st !== 'failed') { other = v.row; return undefined; } } if (v && v.row === key) return undefined; return { row: key, at: iso() }; });
  if (!r.ok) throw new Error('could not check for a double'); return other;
}

/* ── 3. the list the page shows ── */
const DONE = { applied: 1, ignored: 1, held: 1, auto: 1 };
function trim(list){
  const by = (a, b) => s(a.at) < s(b.at) ? -1 : s(a.at) > s(b.at) ? 1 : 0, done = list.filter(x => DONE[x.status]).sort(by).slice(-KEEP_DONE), wait = list.filter(x => !DONE[x.status]).sort(by).slice(-KEEP_WAIT);
  return done.concat(wait).sort(by);
}
/* add these items (one id once; a held one is replaced by the let-in one; a person's newer change stays) */
function addItems(list, items){
  let n = 0; list = arr(list).slice();
  items.forEach(it => { const i = list.findIndex(x => x && x.id === it.id); if (i < 0) { list.push(it); n++; } else if (list[i].status === 'loading' ? it.status !== 'loading' : list[i].sender && list[i].sender.hold && !(it.sender && it.sender.hold)) { list[i] = Object.assign({}, it, { updatedAt: iso(Math.max(D.now(), (Date.parse(list[i].updatedAt) || 0) + 1)) }); n++; } });
  return n ? trim(list) : null;
}
async function pendingItems(need){ return (await openRows(need)).filter(r => r.item && r.item.id); }
async function putItem(key, item){
  const a = await setRow(key, { item, st: item.status === 'held' || (item.sender && item.sender.hold) ? 'held' : item.status === 'auto' ? 'auto' : 'saved', itemId: item.id, claimId: s(item.match && item.match.claimId) }); if (!a.ok) return a;   /* first its own row: from here on it cannot be lost */
  const r = await merge([item]); if (r.ok) await setRow(key, { merged: iso() });
  return r;
}
/* the mail service has not handed over the text or a file yet: the e-mail shows at once as "Still loading" (who, the subject) and is replaced when it is complete */
function bare(r, status, text){ const e = (r && r.evt) || {}, f = e.from && typeof e.from === 'object' ? s(e.from.email || e.from.address) : s(e.from), a = /<([^>]+)>/.exec(f); return { id: 'IN-' + s(r.id), at: r.at, updatedAt: iso(), from: { name: s(a ? f.slice(0, f.indexOf('<')) : '').replace(/^"|"$/g, ''), email: low(a ? a[1] : f) }, to: [], subject: s(e.subject), text, date: s(e.created_at), files: [], skipped: [], facts: { ok: false }, match: { claimId: '', conf: 0, why: text, candidates: [] }, status }; }
async function loading(r){ if (!r || !r.id) return null; return merge([bare(r, 'loading', 'Still loading: the text and files are on their way.')]); }
async function merge(own){ return change('gc_kv', K_LIST, async v => { const more = (await pendingItems('merged')).map(r => r.item).filter(x => !own.some(o => o.id === x.id)); const next = addItems(arr(v), own.concat(more)); return next === null ? undefined : next; }); }

/* ── 4. who wrote it ── kind: team · adjuster · approved (let in before, or a known program) · contact (a customer, sub or vendor) · new · unconfirmed.
   hold = nothing is opened or filed by itself; money = may its amounts become one-tap suggestions */
const FREE = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|mac|comcast|att|sbcglobal|bellsouth|verizon|protonmail|proton|gmx|mail|zoho|yandex|charter|cox)\.[a-z.]+$/i;
/* did the mail check prove the sender? Only the TOPMOST Authentication-Results line counts (ours: the service that received it; lines further
   down came with the e-mail and anybody can write them). No such line = not confirmed. For mail that came in through our own Google group the
   line must PASS for exactly grayco-cs.com, and then Google's word about the original (the topmost ARC line, google.com's own) must pass for
   exactly the sender's domain. A sender known only from Reply-To is never confirmed. */
const OUR_DOM = 'grayco-cs.com', top = x => s(Array.isArray(x) ? x[0] : x);
function results(line){   /* → { host, m: [{ how, res, p: { 'header.from': … } }] } */
  const seg = s(line).replace(/\([^()]*\)/g, ' ').split(';').map(s).filter(Boolean); if (/^i\s*=\s*\d+$/i.test(seg[0] || '')) seg.shift();
  const host = low((seg.shift() || '').split(/\s/)[0]), m = [];
  for (const x of seg) { if (/^i\s*=\s*\d+$/i.test(x)) break;   /* a second line glued on behind */ const k = /^(spf|dkim|dmarc)\s*=\s*([a-z]+)/i.exec(x); if (!k) continue; const p = {}; x.replace(/\b((?:header|smtp)\.[a-z]+)\s*=\s*"?([^\s;,"]+)/gi, (_, a, v) => { if (!(low(a) in p)) p[low(a)] = low(v).replace(/^@|[>.]+$/g, ''); return ''; }); m.push({ how: low(k[1]), res: low(k[2]), p }); }
  return { host, m };
}
const domIn = v => s(v).split('@').pop(), same = (d, dom) => !!d && d.indexOf('.') > 0 && (d === dom || dom.endsWith('.' + d) || d.endsWith('.' + dom));
function verified(headers, from, via){
  const H = headers || {}, t = top(H['authentication-results']), A = results(t), dom = domIn(low(from)), v = Object.assign(MG.verdict(Object.assign({}, H, { 'authentication-results': t })), { any: !!t });
  const lines = arr(H['authentication-results']).slice(1).map(results);   /* more than one line: every one must agree, so a line the sender wrote never helps */
  const dk = x => domIn(x.p['header.d'] || x.p['header.i']), fail = A.m.some(x => x.how === 'dmarc' && x.res === 'fail');
  if (!t || fail || !dom) return { ok: false, v };
  const direct = L => L.m.some(x => x.res === 'pass' && ((x.how === 'dmarc' && (!x.p['header.from'] || same(domIn(x.p['header.from']), dom))) || (x.how === 'dkim' && same(dk(x), dom))));
  if (!via && direct(A) && lines.every(direct)) return { ok: true, v };
  const mine = L => L.m.some(x => x.res === 'pass' && ((x.how === 'spf' && domIn(x.p['smtp.mailfrom']) === OUR_DOM) || (x.how === 'dkim' && dk(x) === OUR_DOM)));
  const ours = mine(A) && lines.every(mine);
  const G = results(top(H['arc-authentication-results']) || top(H['x-original-authentication-results']));
  const google = /^([a-z0-9-]+\.)*google\.com$/.test(G.host) && G.m.some(x => x.how === 'dmarc' && x.res === 'pass' && domIn(x.p['header.from']) === dom);
  return { ok: via !== 'reply-to' && ours && google, v };
}
async function senderOf(mail, claims, o){
  const from = low(mail.from && mail.from.email), dom = from.split('@')[1] || '', V = verified(mail.headers, from, mail.via), ok = V.ok, spoof = MG.spoofed(V.v), out = { kind: 'new', label: ok ? 'New sender' : 'New sender, not confirmed', ok, hold: true, money: false, code: spoof ? 'spoof' : 'unknown', auth: V.v };
  let st = null; try { st = await MG.settings(); } catch (e) {}
  const guardOff = !!(st && st.on === false), open = !!(st && st.mail.boxes.claims === 'open'), team = await MG.teamSet();
  let kind = '';
  if (team.has(from)) kind = 'team';
  else { const adj = [].concat.apply([], arr(claims).filter(c => c && c.deleted !== true).map(c => [(c.adjuster || {}).email, (c.deskAdjuster || {}).email, ((c.links || {}).email || {}).to, ((c.links || {}).dash || {}).email].join(',').split(/[,;\s]+/).map(low).filter(e => /@/.test(e))));
    if (adj.indexOf(from) >= 0 || (dom && !FREE.test(from) && adj.some(e => e.split('@')[1] === dom))) kind = 'adjuster';
    else { let kn = []; try { kn = arr((await MG.D.read(MG.KEYS.known)).v); } catch (e) {} const rooms = arr(st && st.mail.knownDomains); if (kn.some(k => k && (k.v === from || (k.v === '@' + dom && !FREE.test(from))) && (!Array.isArray(k.boxes) || k.boxes.indexOf('*') >= 0 || k.boxes.indexOf('claims') >= 0)) || rooms.some(d => dom === d || dom.endsWith('.' + d))) kind = 'approved';
      else if (await MG.isKnown(from, 'claims')) kind = 'contact'; } }
  if (!kind && ok && TJ.programOf(from)) kind = 'approved';   /* patch TPAJOBS: the program itself, proven by the mail check: never held as a new sender, never counted as a flood */
  if (!kind && (guardOff || open)) kind = 'contact';
  if (o && o.released && !kind) kind = 'approved';
  if (!kind) return out;
  out.kind = kind; out.label = { team: 'GrayCo team', adjuster: '', approved: '', contact: 'In our contacts, not the adjuster' }[kind]; out.hold = false; out.code = ''; out.money = kind !== 'contact';
  if (!ok && !guardOff) { out.label = 'Sender not confirmed'; out.kind = 'unconfirmed'; out.money = false; out.code = spoof ? 'spoof' : 'unverified'; out.ask = !(o && o.released); }   /* shown at once with the claim it seems to belong to; a person puts it there */
  if (kind === 'contact' && !(o && o.released)) out.ask = true;   /* a customer or a sub who writes a claim number: suggested, not filed (his own claim: claim-inbox.js) */
  return out;
}
/* what was read from a mail whose sender is not proven, or is not the adjuster, never becomes a one-tap suggestion; the text stays to read */
const KEEPF = ['ok', 'rules', 'ai', 'why', 'summary', 'mail_kind', 'attachments'];
function noMoney(f){ const o = {}; if (!f) return f; KEEPF.forEach(k => { if (f[k] !== undefined) o[k] = f[k]; }); return o; }

/* ── 5. app notices (never a text or an e-mail) ── who, by position, never by name:
     claim   a new claim or new loss    → the insurance project manager position AND the admins (not an admin the lead alert already reached)
     reply   mail filed on a claim      → the person the claim's job is assigned to; nobody → the position; nobody → the admins
     look    not confirmed, to match, could not be read → the position; nobody → the admins
             a new sender → the position AND the admins: only an admin may let a sender in (patch XACTIN)
     hold    the mail guard paused the address → the admins, once an hour
   Every e-mail counts. Those of one claim (or of one kind) inside ten minutes share one notice on the phone that says how many. At night
   they wait for the one 7 AM bundle (staffpush / staffquiet), except an emergency or something due within a day. The notice says the job and
   the kind of mail, no amounts and nothing from the text, and opens that e-mail. It runs after the e-mail is saved; a failure stops nothing. */
const PM_POS = ['insurance_pm', 'senior_insurance_pm'];
const SOON = /\b(?:with)?in (?:the next )?(?:24|twenty[- ]?four) hours\b|\b(?:by|due|before) (?:end of (?:the )?day|eod|cob|close of business|today|tomorrow)\b/i;
/* rings at night: a loss that is happening now or happened today or yesterday, whatever old things the mail also mentions. Silent until 7 AM: only a mail that
   clearly speaks of old damage (its date, or the words) with nothing happening now, and wind, hail or storm damage without a date. In doubt it rings. */
const NOWL = [/\bwater\b(?!\s*(?:heater|proof|mark))|\bflood|\bburst|\bbroken pipe|\bleak(?:s|ed|ing|age)?\b|\bsew(?:age|er)\b/i, /\bfire\b|\bsmoke\b|\bsoot\b/i, /\bboard(?:ed|ing)?[ -]?up\b|\btarp|\b(?:hole|opening) in (?:the|my|our|a) (?:roof|wall)|\broof (?:is |was )?(?:open|off|gone|blown|blew|collapsed|caved)|\bopen roof\b/i,
  /\b(?:tree|limb)\b.{0,40}\b(?:on|onto|through|into|hit)\b.{0,20}\b(?:roof|house|home|garage|building)\b/i, /\b(?:no|without) heat\b|\b(?:heat|furnace) (?:is |went )?out\b/i, /(?<!non[- ])\bemergenc/i];
const MOREL = /\btuber[ií]a|\bagua\b|\binundaci[oó]n|\binundad|\bincendio\b|\bfuego\b|\bfuga\b|\bgotea|\bmitigation (?:is )?(?:needed|required|requested)\b|\boverflow|\bcollaps|\bcaved?\b|\bcoming in\b|\bsump pump\b|\b(?:car|truck|vehicle|suv|van)\b.{0,30}\b(?:into|through|hit|struck)\b.{0,20}\b(?:house|home|building|wall|garage|store|shop|office|porch|kitchen|room|apartment|unit)\b|\b(?:house|home|building|wall|garage|store|shop|office|apartment)\b.{0,20}\b(?:hit|struck) by an? (?:\w+ )?(?:car|truck|vehicle|suv|van)\b|\bwall is open\b|\bexplosion|\bexploded|\blightning\b|\btornado|\bgas leak|\bsoak(?:ed|ing)\b|\bsaturated\b|\b(?:still|is|are|was|were|all|got) (?:\w+ )?wet\b|\bwet (?:floor|carpet|drywall|ceiling|wall|hardwood|cabinet|basement|kitchen|insulation)|\b(?:lines?|hoses?|pipes?|heater|fitting|valve|faucet|toilet|dishwasher|washing machine|ice ?maker|refrigerator)\b[^.!?\n]{0,30}\b(?:broke|failed|split|cracked|blew|let go|came (?:off|loose|apart))\b/i;
const ONGOING = /\bright now\b|\bstill (?:leaking|coming|running|wet|open|burning|dripping)\b|\b(?:is|are|keeps?) (?:still )?(?:coming|pouring|leaking|running|flooding|rising|dripping)\b|\bcoming in\b|\bactive(?:ly)? (?:leak|water|fire)|\bstanding water\b|\b(?:feet|foot|ft|inch(?:es)?) of water\b|\bsewage\b|(?<!non[- ])\bemergenc|\basap\b|\b(?:no|without) heat\b|\bopen roof\b|\b(?:leaks?|leaking|floods?|flooded|wet|overflowed) again\b|\b(?:mitigation|extraction|dry[- ]?out|water removal) (?:is )?(?:needed|required|requested)\b|\bneeds? (?:mitigation|extraction|(?:a )?dry[- ]?out)\b|\bse rompi[oó]|\bhay agua\b|\binundad|\bemergencia\b|\best[aá] goteando\b/i;
const TODAY = /\btonight\b|\btoday\b|\byesterday\b|\bthis (?:morning|afternoon|evening|night)\b|\blast night\b|\bjust (?:now|happened|burst|broke|started|flooded|collapsed)\b|\b(?:an|one|two|three|a few|\d+) (?:minutes?|hours?) ago\b/i;
const OLDL = /\bold(?:er)? (?:\w+ )?(?:hail|storm|wind|water|fire|smoke|roof|leak|damage|loss|claim)|\b(?:previous|prior|earlier|existing|historic\w*) (?:\w+ )?(?:damage|loss|leak|claim|fire|storm)|\blast (?:week|year|month|spring|summer|fall|autumn|winter|season|january|february|march|april|may|june|july|august|september|october|november|december)\b|\b(?:\d+|a|several|few|two|three|four|six) (?:weeks?|months?|years?) ago\b/i;
/* these words speak of the whole claim, not of something beside it */
const OLDALL = /\bre-?inspect|\bre-?open(?:ed|ing)?\b|\balready (?:dried|dry|repaired|mitigated|tarped)|\bdry(?:ing|[- ]?out) (?:is )?(?:complete|done|finished)|\brebuild only\b|\bnon[- ]?emergenc|\b(?:loss|damage|leak|fire|it|this|that) (?:was|is|happened|occurred|took place|dates?|goes back)\b[^.!?\n]{0,30}(?:\blast (?:week|year|month|spring|summer|fall|autumn|winter)\b|\b(?:weeks?|months?|years?) ago\b)/i;
/* "no active leak", "nothing is leaking now", "send the photos today" say that nothing happens, or only when an answer is due */
const NOTNOW = /\bemergency\b[^\n:|]{0,24}[:|][ \t]*(?:no|n|false|none)\b|\b(?:invoice|bill|payment|balance)\b[^.!?\n]{0,40}\b(?:mitigation|restoration|drying|dry[- ]?out|services?)\b|\bno (?:more |longer |active |current |further )(?:\w+ )?(?:leak\w*|water|coming in|running|sewage)(?: (?:right )?now| today)?|\b(?:not|nothing)(?: is)? (?:leaking|coming in|running|active|wet|an emergency)(?: (?:right )?now| any ?more| today)?|\b(?:estimate|report|invoice|photos?|documents?|paperwork|supplement|appointment|quote)\b[^.!?\n]{0,25}\b(?:today|tonight|asap|this (?:morning|afternoon|evening))\b/ig;
function nowLoss(text, lossDate){
  const x = s(text).replace(NOTNOW, ' '), v = Date.parse(s(lossDate)), age = isFinite(v) ? D.now() - v : null, isL = t => NOWL.some(r => r.test(t)) || MOREL.test(t);
  if (age !== null && age < 2 * 864e5) return true;                                /* a loss of today or yesterday */
  if (!isL(x)) return /\bstorm|\bhurricane/i.test(x) && TODAY.test(x);
  if (ONGOING.test(x) || TODAY.test(x)) return true;
  if (age !== null && age > 14 * 864e5) return false; if (OLDALL.test(x)) return false;
  return x.split(/[.!?\n;]+/).some(t => isL(t) && !OLDL.test(t));                  /* one sentence about the loss that says nothing of "old" is enough */
}
function urgent(o){
  const x = o.item || {}, all = [s(x.subject), s(x.text)].concat(arr(x.files).map(f => s(f && f.name).replace(/[_-]+/g, ' '))).join(' \n');
  /* patch XACTIN: a new loss with one of these words goes out at once, at night too; also when a sender we have not met writes it like an assignment */
  if (o.kind === 'claim' || o.kind === 'unsure' || o.kind === 'progjob' /* patch TPAJOBS */ || (o.kind === 'look' && s(x.sender && x.sender.kind) === 'new')) { let fresh = o.kind !== 'look'; if (!fresh) try { fresh = require('./claim-lead.js').looksNew({ subject: s(x.subject), text: s(x.text) }, {}).yes; } catch (e) {} return fresh && nowLoss(all, (x.facts || {}).date_of_loss); }
  if (o.kind === 'late') return nowLoss(all, (x.facts || {}).date_of_loss);
  if (o.kind !== 'reply') return false; const v = Date.parse(s((x.facts || {}).site_visit)); return (isFinite(v) && v > D.now() && v - D.now() < 864e5) || SOON.test(s(x.subject) + ' ' + s(x.text));
}
async function pmHolders(P){ const PS = require('./positions-store.js'); return arr(PS.holders(PM_POS, await PS.load(), P || await MG.D.people())); }
async function people(o){
  const P = await MG.D.people(), adm = (await MG.adminEmails()).map(low), users = arr(P.users), out = new Set();
  let pos = []; try { pos = (await pmHolders(P)).map(x => low(x && x.email || x)).filter(Boolean); } catch (e) {}
  if (o.kind === 'late') { [low(o.email)].concat(adm).forEach(e => { if (e) out.add(e); }); return Array.from(out); } if (o.kind === 'back') return adm;
  if (o.kind === 'hold') return adm;
  if (/^prog(?:verify|test|other)$/.test(o.kind)) return adm;   /* patch TPAJOBS: the address, a test, papers: the admins */
  if (o.kind === 'progjob' || o.kind === 'progcancel') { pos.concat(adm, [low(o.email)]).forEach(e => { if (e) out.add(e); }); return Array.from(out); }
  if (o.kind === 'claim' && o.given) { let sr = []; try { const PS = require('./positions-store.js'); sr = arr(PS.holders(['senior_insurance_pm'], await PS.load(), P)).map(x => low(x.email)); } catch (e) {} const had = o.alerts && o.alerts.pushed > 0 ? arr(o.alerts.to).map(low) : []; return Array.from(new Set([low(o.given.email)].concat(sr.concat(adm).filter(e => had.indexOf(e) < 0)).filter(Boolean))); }   /* patch CLAIMSTRAIGHT: the insurance PM who got it, the Senior Insurance PM, the Admins */
  if (o.kind === 'claim' || o.kind === 'unsure') { const had = o.alerts && o.alerts.pushed > 0 ? arr(o.alerts.to).map(low) : []; pos.forEach(e => out.add(e)); adm.forEach(e => { if (had.indexOf(e) < 0) out.add(e); }); return Array.from(out); }
  if (o.kind === 'reply' && o.claim) { const p = arr(o.projects).find(x => x && s(x.id) === s(o.claim.projectId)) || {}, nm = low(p.pm || p.projectManager);
    if (nm) { const live = arr(P.staff).filter(r => r && r.active !== false), u = users.find(x => x && x.active !== false && (low(x.name) === nm || low(x.email) === nm)) || live.find(r => low(r.name) === nm || low(r.email) === nm); if (u && live.some(r => low(r.email) === low(u.email))) return [low(u.email)]; } }
  if (o.kind === 'look' && s(o.item && o.item.sender && o.item.sender.kind) === 'new') return Array.from(new Set(pos.concat(adm)));
  return pos.length ? pos : adm;
}
async function notice(o){
  try {
    const x = o.item || {}, job = s(o.claim && (o.claim.title || o.claim.insured)), to = await people(o); if (!to.length) return { skipped: 'nobody' };
    const group = /^prog/.test(o.kind) ? 'p-' + s(x.id) : o.kind === 'reply' ? 'c-' + s(o.claim && o.claim.id) : o.kind === 'claim' || o.kind === 'unsure' ? 'n-' + s(x.id) : /^(again|late|back)$/.test(o.kind) ? o.kind[0] + '-' + s(o.lead) : o.kind + '-' + s(x.sender && x.sender.kind);
    const n = await MG.D.hit('cmn:' + group, o.kind === 'hold' ? 3600 : 600); if (o.kind === 'hold' && n > 1) return { skipped: 'told this hour' };
    const PG = x.prog || {}, pn = s(PG.name) || 'The program';   /* patch TPAJOBS */
    const what = s(x.sender && x.sender.kind), one = o.kind === 'progjob' && PG.kind === 'ask' ? [pn + ' wrote about a claim we do not have', 'Look at it: it may be a new job.'] : o.kind === 'progjob' ? ['New program job: open it', pn + ' says there is a new job, but not which one. Open it there and make the claim.']
      : o.kind === 'progcancel' ? ['The program took a job back' + (job ? ': ' + job : ''), pn + ' says it is ' + (PG.gone === 'reassigned' ? 'reassigned to somebody else' : 'cancelled') + '. Nothing is deleted. Call them before more work is done.']
      : o.kind === 'progverify' ? ['Confirm the claims@ address', pn + ' sent the mail for it. Open it on the computer and press the link or copy the code.']
      : o.kind === 'progtest' ? ['The test from ' + pn + ' arrived', 'Its notices reach the CRM.']
      : o.kind === 'progother' ? ['Mail from ' + pn, 'Not a job. It is in the claims mail.']
      : o.kind === 'claim' && PG.kind === 'job' ? ['New ' + (s(PG.program) || pn) + ' job' + (s(o.name) ? ': ' + s(o.name) : ''), (!o.given ? 'It waits in Leads.' : o.given.picks ? 'The Senior Insurance PM picks who takes it.' : 'It was given to the insurance PM.') + (o.nophone ? ' No phone number in the notice: open it in ' + pn + '.' : '') + (arr(PG.more).length ? ' The mail names ' + PG.more.length + ' more job' + (PG.more.length > 1 ? 's' : '') + ': make a claim for ' + (PG.more.length > 1 ? 'each' : 'it') + ' too.' : '')]
      : o.kind === 'hold' ? ['Claims mail is on hold', 'Too many e-mails came at once. All are kept in the Insurance tab. An admin can resume it in Security.']
      : o.kind === 'claim' ? ['New claim' + (s(o.name) ? ': ' + s(o.name) : ''), 'It came by e-mail to claims@' + (!o.given ? ' and waits in Leads.' : o.given.picks ? '. The Senior Insurance PM picks who takes it.' : '. It was given to the insurance PM.')]
      : o.kind === 'late' ? ['Nobody has opened this new claim yet' + (s(o.name) ? ': ' + s(o.name) : ''), 'It has been waiting for ' + Math.round(+o.min || 15) + ' minutes. Please call the customer.'] : o.kind === 'back' ? ['A new claim was given back' + (s(o.name) ? ': ' + s(o.name) : ''), 'It needs a new project manager. Open it to give it to somebody.']
      : o.kind === 'unsure' ? ['Possible new claim', 'The job list was not whole, so no lead was made by itself. Check if we have this job.']
      : o.kind === 'again' ? ['More mail on a new claim' + (s(o.name) ? ': ' + s(o.name) : ''), 'It is on the lead.']
      : o.kind === 'reply' ? [(o.adjuster ? 'The adjuster wrote' : 'New mail on the claim') + (job ? ': ' + job : ''), 'It is on the claim.']
      : what === 'new' ? ['Claims mail from a new sender', 'Look at it and let the sender in.'] : what === 'unconfirmed' ? ['Claims mail, sender not confirmed' + (job ? ': ' + job : ''), 'Look at it before it goes on the claim.'] : ['Claims mail to match' + (job ? ': ' + job : ''), 'Put it on its claim.'];
    const many = n > 1 && o.kind !== 'hold' ? [o.kind === 'reply' ? n + ' new e-mails on ' + (job || 'this claim') : what === 'new' ? n + ' claims e-mails from new senders' : what === 'unconfirmed' ? n + ' claims e-mails, sender not confirmed' : n + ' claims e-mails to look at', 'All of them are in the list.'] : one;
    const url = o.kind === 'reply' || (o.kind === 'progcancel' && o.claim) ? '/?app=claims&claim=' + enc(s(o.claim && o.claim.id)) + '&mail=' + enc(x.id) : /^(claim|again|late|back)$/.test(o.kind) && s(o.lead) ? '/#leads&lead=' + enc(o.lead) : '/?app=claims&mail=' + enc(s(x.id)), tag = ('gc-cm-' + group).slice(0, 60);
    if (urgent(o)) return await D.push(to, { title: '🚨 ' + one[0], body: one[1], url, tag }, { emergency: true });
    let sp = { quiet: [], go: to }; try { sp = await require('./staffquiet.js').split(to); } catch (e) {}
    const out = {}; if (sp.quiet.length) out.night = await D.push(sp.quiet, { title: one[0], body: one[1], url, tag }, {});   /* each is one line of the morning notice */
    if (sp.go.length) out.now = await D.push(sp.go, { title: many[0], body: many[1], url, tag }, {}); return out;
  } catch (e) { try { console.log('[claim-mail] notice not sent: ' + s(e && e.message).slice(0, 80)); } catch (x) {} return { error: s(e && e.message).slice(0, 80) }; }
}

/* ── 5b. a new claim given to the position (roleassign.js rule 'clm') ──
   leadMark: he opened it / he gives it back to the admins (it stays with him until an admin moves it). late: 15 minutes, not opened, nobody called:
   one more notice to him and the admins, then never again. In his quiet hours nothing runs; a claim from the night counts from 7:15, an emergency at once. */
const LATE_MS = 15 * 60e3;
async function leadMark(id, op, who){
  if (op !== 'open' && op !== 'back') return { ok: false, code: 400, error: 'Unknown.' }; let r = { ok: false, code: 404, error: 'This new claim is not in the list any more.' }, tell = null;
  const w = await change('gc_kv', K_LIST, v => { tell = null; const x = arr(v).find(y => y && (y.id === id || s(y.lead && y.lead.id) === id)); if (!x || !x.lead) return undefined; const L = x.lead, to = low((L.assignedTo || {}).email);
    if (to !== who.email && !(op === 'open' && who.admin)) { r = { ok: false, code: 403, error: 'It was given to somebody else.' }; return undefined; } r = { ok: true };
    if (op === 'open') { if (L.openedAt || to !== who.email) return undefined; L.openedAt = iso(); L.openedBy = who.email; }
    else { if (L.back) return undefined; L.back = { at: iso(), by: who.email, name: who.name }; tell = { kind: 'back', item: x, lead: s(L.id), name: s((x.facts || {}).insured_name) }; }
    x.updatedAt = iso(Math.max(D.now(), (Date.parse(x.updatedAt) || 0) + 1)); return v; });
  if (!w.ok && r.ok) return { ok: false, code: 503, error: 'Busy. Try again in a minute.' }; if (tell) await notice(tell); return r;
}
const TOUCH = ['contactedAt', 'lastContact', 'lastContacted', 'lastContactAt', 'firstContactAt'];
async function late(){
  const now = D.now(), old = x => x && x.status === 'lead' && x.lead && x.lead.made && x.lead.assignedTo && x.lead.assignedTo.now && !x.lead.openedAt && !x.lead.back && !x.lead.lateAt && now - Date.parse(x.at) >= LATE_MS && now - Date.parse(x.at) < 864e5;
  const l = arr((await readKv('gc_kv', K_LIST)).v).filter(old); if (!l.length) return 0; const taken = arr((await readKv('gc_kv', 'gc_claims').catch(() => ({}))).v).filter(c => c && c.deleted !== true && s(((c.progNotice || {}).status || {}).k)); const leads = await require('./kvpieces.js').list('leads'), box = arr((await readKv('gc_lead_inbox_kv', 'gc_lead_inbox').catch(() => readKv('gc_kv', 'gc_lead_inbox'))).v); let n = 0;
  for (const x of l) {
    if (taken.some(k => s(k.id) === s((x.match || {}).claimId))) continue;   /* the program took the job back: nobody calls that customer */
    const id = s(x.lead.id), c = leads.find(y => y && (s(y.inboxId) === id || s(y.id) === id)) || {}, i = box.find(y => y && s(y.id) === id) || {}, to = low(x.lead.assignedTo.email), em = urgent({ kind: 'late', item: x });
    const moved = [c.pmEmail, i.pmEmail].map(low).some(e => e && e !== to), done = [c, i].some(y => TOUCH.some(k => s(y[k])) || y.deleted || /^(dismissed|merged|closed|lost|won|converted|archived)$/i.test(s(y.status)));
    if (!done && !moved && !em) { let q = { quiet: [] }; try { q = await require('./staffquiet.js').split([to]); } catch (e) {} if (q.quiet.length) continue; const t = new Date(now).toLocaleTimeString('en-GB', { timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit' }); if (t >= '07:00' && t < '07:15') continue; }
    let mine = false; const w = await change('gc_kv', K_LIST, v => { mine = false; const y = arr(v).find(z => z && z.id === x.id); if (!old(y)) return undefined; y.lead.lateAt = iso(); y.updatedAt = iso(Math.max(now, (Date.parse(y.updatedAt) || 0) + 1)); mine = true; return v; });
    if (w.ok && mine && !done && !moved) { await notice({ kind: 'late', item: x, lead: id, name: s((x.facts || {}).insured_name), email: to, min: (now - Date.parse(x.at)) / 60e3 }); n++; }
  }
  return n;
}

/* ── 6. the sweep: run = (evt) → hand the e-mail to the background half again ; refile = (item) → put it on its claim ── */
async function sweep(o){
  const out = { open: 0, again: 0, closed: 0, healed: 0, failed: 0 }, rows = await openRows(), now = D.now(); out.open = rows.length;
  const settled = rows.filter(r => r.item && now - Date.parse(r.merged || r.at) > SETTLE_MS);
  if (rows.some(r => r.item)) { const T0 = await readKv('gc_kv', K_LIST).catch(() => null); const have = {}; if (T0) arr(T0.v).forEach(x => { if (x) have[x.id] = 1; });
    if (T0) { const miss = rows.filter(r => r.item && !have[r.item.id]); if (miss.length) { const m = await merge(miss.map(r => r.item)); if (m.ok) { out.healed += miss.length; for (const r of miss) await setRow(r.key, { merged: iso() }); } }
      for (const r of settled) { if (!have[r.item.id]) continue; if (require('./claimfile.js').goes(r.item) && o && o.refile) { const f = await o.refile(r.item).catch(() => ({ ok: false })); if (!f.ok && f.why === 'busy') continue; if (!f.ok && f.estimate && (r.estTries || 0) < 12) { await setRow(r.key, v => ({ estTries: (v.estTries || 0) + 1 })); continue; } } await close(r.key, r.st, r.what, { itemId: r.item.id, claimId: s(r.claimId) }); out.closed++; } } }
  for (const r of rows.filter(r => !r.item)) {
    if (r.lock && now - Date.parse(r.lock.at) < LOCK_MS) continue; if (!r.lock && now - Date.parse(r.at) < 90e3 && !(r.tries > 0)) continue;   /* it is being read right now */
    if ((r.tries || 0) >= MAX_TRIES) { const it = bare(r, 'to-match', 'This e-mail came in, but its text could not be read. Open it in the claims@ group in Gmail.');
      const p = await putItem(r.key, it); if (p.ok) { out.failed++; await setRow(r.key, { what: 'could not be read' }); await notice({ kind: 'look', item: it }); } continue; }
    if (o && o.run && r.evt && r.evt.email_id) { if (await o.run({ type: 'email.received', data: r.evt })) out.again++; }
  }
  return out;
}
/* the log: every e-mail's id, when, what happened; and the count that must agree: in = shown + own copies + doubles + still being read */
async function log(days){
  const T = await MG.D.table(), since = iso(D.now() - (days || 7) * 864e5), rows = [];
  for (let off = 0; off < 20000; off += 1000) { const r = await sb(T + '?select=key,value&key=like.' + enc(PRE + '*') + '&value-%3E%3Eat=gte.' + enc(since) + '&order=key.asc&limit=1000&offset=' + off); if (!r.ok) throw new Error('read ' + r.status); const l = arr(await r.json()); l.forEach(x => rows.push(x.value || {})); if (l.length < 1000) break; }
  const c = { in: rows.length, shown: 0, copies: 0, own: 0, notClaims: 0, working: 0, withVerdict: 0, withoutVerdict: 0 };
  rows.forEach(r => { if (r.st === 'duplicate') c.copies++; else if (r.st === 'own') c.own++; else if (r.st === 'not-claims') c.notClaims++; else if (r.itemId) c.shown++; else c.working++; });
  rows.forEach(r => { if (r.verdict === 'yes') c.withVerdict++; else if (r.verdict === 'no') c.withoutVerdict++; });   /* does the mail service hand over the mail check at all? */
  c.agree = c.in === c.shown + c.copies + c.own + c.notClaims + c.working;
  return { ok: true, days: days || 7, count: c, rows: rows.map(r => ({ id: s(r.id), at: r.at, st: r.st, what: s(r.what), claimId: s(r.claimId), itemId: s(r.itemId), tries: r.tries || 0, verdict: s(r.verdict), open: !!r.open })).sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 2000) };
}
module.exports = { D, K_LIST, PRE, receive, lock, close, release, setRow, row, firstOf, messageKey, eventKey, putItem, merge, addItems, trim, change, readKv, writeKv, pmHolders, nowLoss, leadMark, late, pendingItems, openRows, loading, senderOf, verified, noMoney, urgent, notice, sweep, log };
