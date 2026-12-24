/* netlify/functions/_lib/claimest.js — patch XACTIN: an estimate that comes to claims@ is read HERE, the moment it arrives, with nobody's CRM open.

   The same reader (xactread-core.js) and the same comparison (xactcmp-core.js) as the page; no key, nothing leaves the server.
   look(files)      what each attachment is: an estimate (with its claim number, insured, address), a photo report, a scan …
   file(item, D)    puts the estimates of a matched e-mail on their claim, with THE SAME ids as the page ('EST-' + item + '-' + n), so the page doing it
                    again changes nothing:
       a report style the office has said "Looks right" to once, every printed total agrees, and it is clear who wrote it
            → the next version on the claim, empty claim fields filled, compared with ours, one journal line;
       anything else (first time a style comes in, totals that do not agree, a scan, not sure whose) → claim.estIn: waits for one look.
            Nothing on the claim changes before that.
   An estimate whose own claim number belongs to ANOTHER claim of ours is not filed under the claim the e-mail names.
   A file out of a job's or a lead's own Files (item.files_ = true, _lib/sketchin.js) goes the same way, by the same rules. The same estimate twice (the same file,
   or the same lines and amounts), by whatever way: one version.
   The e-mail list keeps no amounts. Nothing here sends anything to anyone. */
'use strict';
const RD = require('../../../xactread-core.js'), CMP = require('../../../xactcmp-core.js');
const s = v => v == null ? '' : String(v).trim(), low = v => s(v).toLowerCase(), arr = v => Array.isArray(v) ? v : [], num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const cn = v => low(v).replace(/[^a-z0-9]/g, '').replace(/^0+/, ''), money = v => (v < 0 ? '-$' : '$') + Math.abs(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const SKI = require('./sketchin.js');   /* patch XACTSKETCH: a sketch file (DXF, a PDF with only the floor plan, a locked ESX) goes on claim.sketches */
const EST = /\.(pdf|xlsx|csv|esx|dxf|skx|sfz)$/i, SEEN = new Map();   /* file ref → R, for the few seconds between reading and filing */
const within = (p, ms) => { let t; return Promise.race([p, new Promise(r => { t = setTimeout(() => r({ ok: false, kind: 'unreadable', message: 'Reading took too long.' }), ms); })]).finally(() => clearTimeout(t)); };
async function readOne(buf, name){ if (/\.(dxf|skx|sfz)$/i.test(name)) { const k = await RD.sketch(buf, { name }).catch(() => ({ type: name.split('.').pop().toLowerCase(), open: false, say: 'This file could not be read.' })); return { ok: false, kind: 'sketch', message: k.say, header: { claimNumber: k.claimNumber, lossAddress: k.lossAddress }, sk: k }; } try { return await within(RD.read(buf, { name }), 45000); } catch (e) { return { ok: false, kind: 'unreadable', message: 'This file could not be read.' }; } }

/* files: [{ name, type, buf }] → [{ kind, … } | null] in the same order */
async function look(files){
  const out = []; for (const f of arr(files)) {
    if (!f || !f.buf || !EST.test(s(f.name)) && f.type !== 'application/pdf') { out.push(null); continue; }
    const R = await readOne(f.buf, s(f.name)), H = R.header || {}; const sk = R.sk || RD.sketchOf(R); if (sk && R.kind !== 'sketch' && sk.type !== 'esx') R.kind = 'sketch'; out.push({ ok: !!R.ok, kind: s(R.kind), sk, R, claimNumber: s(H.claimNumber), insured: s(H.insured), address: s(H.lossAddress) });
  } return out;
}
/* the printed facts of the first estimate fill what the e-mail itself does not say */
function facts(looks){ const l = arr(looks).find(x => x && x.ok); if (!l) return {}; const H = l.R.header || {}, o = {}, set = (k, v) => { if (s(v)) o[k] = s(v); }; set('claim_number', H.claimNumber); set('policy_number', H.policyNumber); set('carrier', H.carrier); set('insured_name', H.insured); set('insured_phone', H.insuredPhone); set('insured_email', H.insuredEmail); set('loss_address', H.lossAddress); set('loss_type', H.typeOfLoss); set('date_of_loss', H.dateOfLoss); return o; }
/* words for the claim matcher: what the estimate prints about whose it is */
const words = looks => arr(looks).filter(x => x && (x.ok || x.sk)).map(x => [x.claimNumber && 'Claim ' + x.claimNumber, x.insured, x.address].filter(Boolean).join('\n')).join('\n');
function keep(ref, l){ if (!ref || !l || !l.R) return; SEEN.set(ref, l.R); if (SEEN.size > 12) SEEN.delete(SEEN.keys().next().value); }

const live = c => arr(c && c.estimates).filter(e => e && e.deleted !== true).sort((a, b) => num(a.version) - num(b.version) || (s(a.importedAt) < s(b.importedAt) ? -1 : 1));
function fill(c, est){   /* only what is empty on the claim; never an e-mail address out of a file: our replies go there */
  const H = est.header, f = [], set = (k, v, l) => { if (s(v) && !s(c[k])) { c[k] = s(v); f.push(l); } };
  set('claimNumber', H.claimNumber, 'Claim #'); set('policyNumber', H.policyNumber, 'Policy #'); set('insured', H.insured, 'Insured'); set('address', H.lossAddress, 'Loss address'); if (est.side !== 'grayco') set('carrier', H.carrier, 'Carrier'); set('dateOfLoss', H.dateOfLoss, 'Date of loss'); set('causeOfLoss', H.typeOfLoss, 'Cause of loss');
  if (!num(c.deductible) && est.totals.deductible) { c.deductible = est.totals.deductible; f.push('Deductible'); }
  if (est.side !== 'grayco') { const a = c.adjuster = Object.assign({}, c.adjuster); [['name', 'adjusterName', 'Adjuster'], ['phone', 'adjusterPhone', 'Adjuster phone']].forEach(x => { if (!s(a[x[0]]) && s(H[x[1]])) { a[x[0]] = s(H[x[1]]); f.push(x[2]); } }); }
  if (f.length) c.autoFilled = { fields: f, from: est.id, label: est.label, at: est.importedAt, ok: false };
}
/* theirs against ours: kept like the page keeps it (claim.compares), one line in the journal, "Review the compare" */
function compare(c, est, at){
  const ours = live(c).filter(e => e.side === 'grayco').pop(), came = est.via === 'files' ? 'came in from the Files' : 'came by e-mail';
  if (!ours) { c.inboxReview = { estId: est.id, at, text: 'The adjuster’s estimate ' + came + '. Add our estimate to compare them.' }; return; }
  const id = 'CMP-' + est.id + '~' + ours.id; if (arr(c.compares).some(x => x && x.id === id)) return;
  const R = CMP.compare(est, ours, { deductible: num(c.deductible) }), u = R.under;
  const txt = 'The adjuster’s estimate ' + came + '. ' + (u > 0.004 ? 'It is ' + money(u) + ' lower than ours' : u < -0.004 ? 'It is ' + money(-u) + ' higher than ours' : 'It is the same as ours') + ': ' + R.counts.missing + ' taken out, ' + R.counts.qty + ' with another quantity, ' + R.counts.price + ' with another price, ' + R.counts.carrierOnly + ' added' + (R.possible ? ', ' + R.possible + ' to check' : '') + '.';
  c.compares = arr(c.compares).concat([{ id, carrierId: est.id, graycoId: ours.id, createdAt: at, updatedAt: at, savedAt: at, by: 'GrayCo CRM', decisions: {}, manual: [], ai: [], marks: {}, history: [], summary: { under: u, carrierRcv: R.totals.carrier.rcv, graycoRcv: R.totals.grayco.rcv, carrierAcv: R.totals.carrier.acv, graycoAcv: R.totals.grayco.acv, counts: R.counts, sums: R.sums, possible: R.possible, carrierLabel: s(est.label), graycoLabel: s(ours.label) } }]);
  const nid = 'N-CMP-' + est.id; if (!arr(c.notes).some(n => n && n.id === nid)) c.notes = arr(c.notes).concat([{ id: nid, at, by: 'GrayCo CRM', text: txt, internal: true, compare: { carrierId: est.id, graycoId: ours.id, under: u } }]);
  c.inboxReview = { estId: est.id, graycoId: ours.id, at, text: txt };
}
/* may this sender's file change the claim by itself? Only the adjuster on THIS claim (or a colleague at the same company, or any proven adjuster while the claim has none), and
   ourselves. A customer or other contact who sends "the adjuster's estimate" could have changed it: a person looks and says whose it is. → '' = yes, else why not */
const FREE = /^(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|msn|aol|icloud|me|mac|comcast|att|bellsouth|sbcglobal|verizon|proton|protonmail|gmx|mail|zoho)\./;
function notBy(c, item){
  if (item.files_) return item.cust ? 'It was sent in by the customer. Whose estimate is it?' : '';
  const from = low(item.from && item.from.email), S = item.sender; if (/@([a-z0-9-]+\.)*grayco-cs\.com$/.test(from) && !S) return '';
  if (S && (S.hold || s(S.kind) !== 'adjuster')) return 'Sent by ' + (s(S.kind) === 'contact' ? 'someone in our contacts, not the adjuster' : 'a sender the CRM could not confirm, not the adjuster') + '. Whose estimate is it?';
  const on = [c.adjuster, c.deskAdjuster].map(a => low(a && a.email)).filter(Boolean), d = from.split('@')[1] || '';
  return !on.length || on.indexOf(from) >= 0 || (d && !FREE.test(d) && on.some(x => x.split('@')[1] === d)) ? '' : 'Sent by ' + (from || 'someone') + ', who is not the adjuster on this claim.';
}
/* pure: one read file on the claims list → { did: 'version' | 'wait' | 'there' | '' } */
const no2k = (k, c) => cn(k.claimNumber) && cn(c.claimNumber) && cn(k.claimNumber) !== cn(c.claimNumber);
function add(claims, item, f, i, R, known, mate){
  const id = 'EST-' + item.id + '-' + i, no = R.ok || R.kind === 'sketch' ? cn((R.header || {}).claimNumber) : '', cid = s(item.match && item.match.claimId);
  if (arr(claims).some(c => arr(c && c.estimates).concat(arr(c && c.estIn)).some(e => e && e.id === id))) return { did: 'there' };
  const F_ = !!item.files_, h = RD.refHash(f.ref), byWho = F_ ? s(item.by) : '✉ ' + s(item.from && item.from.email);
  const c = arr(claims).find(x => x && s(x.id) === cid && x.deleted !== true); if (!c) return { did: '' };
  const sk = R.sk || RD.sketchOf(R); if (sk && !(no2k(sk, c))) return SKI.put(c, SKI.entry({ id: 'SK-' + item.id + '-' + i, sk, c, ref: f.ref, name: f.name, size: f.size, by: byWho, via: s(f.zip) ? 'zip' : F_ ? s(item.via) : 'mail', proof: F_ ? 'person' : 'mail', estId: mate || '' }), sk.type === 'esx') ? { did: 'sketch', claimId: c.id } : { did: 'there', claimId: c.id };
  const at = new Date().toISOString(), from = s(item.from && (item.from.name || item.from.email)), ours = F_ || /@([a-z0-9-]+\.)*grayco-cs\.com$/.test(low(item.from && item.from.email)), other = no && s(c.claimNumber) && cn(c.claimNumber) !== no;
  let side = R.ok ? RD.sideFrom(R.header, c.carrier) : ''; side = side === 'grayco' && !ours ? '' : side || (ours ? '' : 'carrier');   /* our own estimate sent back by an adjuster: a person says whose it is */
  const no2 = notBy(c, item), odd = R.ok ? RD.stranger(R.header, c) : ''; if (no2 && (item.sender || F_)) side = '';
  const same = e => (h && RD.refHash(e.fileRef || e.ref) === h) || (R.ok && RD.sameEst(e, R)), waits = arr(c.estIn).filter(q => q && q.status === 'wait' && same(q));
  if ((F_ ? arr(c.estimates).concat(arr(c.estIn)) : live(c)).some(e => e && same(e))) return { did: 'there', claimId: c.id };   /* patch XACTSKETCH: once is enough. Taken off by a person: the Files do not bring it back */
  if (R.ok && live(c).some(e => (e.side === side || no2) && Math.abs(num((e.totals || {}).rcv) - num((R.totals || {}).rcv)) < 0.005 && arr(e.lines).length === arr(R.lines).length && s(e.fileRef) === s(f.ref))) return { did: 'there', claimId: c.id };   /* the very same file sent again */
  if (R.ok && R.verified && known[RD.layKey(R.layout)] && side && !other && !no2 && !odd) {
    const l = live(c), est = RD.toEstimate(R, { id, version: l.length ? num(l[l.length - 1].version) + 1 : 1, kind: l.length ? 'supplement' : 'original', label: (side === 'grayco' ? 'Our estimate' : 'Adjuster’s estimate') + (F_ ? ' (Files ' : ' (e-mail ') + new Date(Date.parse(s(item.at)) || Date.now()).toLocaleDateString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric' }) + ')', fileName: s(f.name), fileRef: s(f.ref), by: '✉ ' + s(item.from && item.from.email), importedAt: at, side });
    est.sideFrom = F_ ? 'the file' : 'e-mail'; if (F_) { est.via = 'files'; est.by = byWho; } else est.inbound = item.id; est.server = true; waits.forEach(q => { q.status = 'done'; q.updatedAt = at; });   /* server: the page still does its own part once (step, papers to approve) */
    c.estimates = arr(c.estimates).concat([est]); fill(c, est); if (side === 'carrier') compare(c, est, at); return { did: 'version', claimId: c.id, side };
  }
  const H = R.header || {}, why = !R.ok && !(sk && other) ? s(R.message) : no2 ? no2 : other ? 'It carries claim number ' + s(H.claimNumber) + ', this claim is ' + s(c.claimNumber) + '.' : odd ? odd : !R.verified ? 'Some totals in it do not agree.' : !side ? 'Whose estimate is it?' : 'The first file in this report style.';
  if (waits.length) return { did: 'there', claimId: c.id };   /* it waits already, from the other way in */
  const q = { id, at, updatedAt: at, name: s(f.name), ref: s(f.ref), type: s(f.type), from: F_ ? byWho : from, mailId: F_ ? '' : item.id, side, status: 'wait', why }; if (R.kind === 'scan') q.scan = true; if (sk) q.sketch = true; if (other || odd) q.other = true; if (F_) q.via = 'files';
  c.estIn = arr(c.estIn).concat([q]); return { did: 'wait', claimId: c.id, side };
}
/* D = { change(fn), settings(), bytes(ref) } */
async function file(item, D){
  const L = arr(item && item.files).map((f, i) => ({ f, i })).filter(x => x.f && s(x.f.ref) && /^(xactimate|esx|sketch)$/.test(x.f.kind)); if (!L.length || !item.match || !s(item.match.claimId)) return { ok: true, n: 0 };
  let known = {}; try { known = (await D.settings() || {}).xactLayouts || {}; } catch (e) { return { ok: false, why: 'settings' }; }
  for (const x of L) { x.R = SEEN.get(s(x.f.ref)); if (!x.R) { const b = await D.bytes(s(x.f.ref)); if (!b) return { ok: false, why: 'the file is not in the storage yet' }; x.R = await readOne(b, s(x.f.name)); } }
  let did = []; const w = await D.change(v => { if (!Array.isArray(v)) throw new Error('claims unreadable'); const m = L.find(x => x.R.ok); did = L.map(x => add(v, item, x.f, x.i, x.R, known, m ? 'EST-' + item.id + '-' + m.i : '')); return did.some(d => d.did === 'version' || d.did === 'wait' || d.did === 'sketch') ? v : undefined; });
  return w.ok ? { ok: true, did } : { ok: false, why: w.why };
}
module.exports = { notBy, readOne, look, facts, words, keep, file, add, EST };
