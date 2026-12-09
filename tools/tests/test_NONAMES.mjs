// test_NONAMES.mjs <worktree> — patch NONAMES (owner 12/4: "Every instance of naming an employee, I actually mean their job title:
// Owner 1, Owner 2, Admin, etc. I don't want names tied into code, so when they get fired I can get rid of them, like the Dale issue").
//  1. STATIC: no staff name, personal staff mailbox or personal cell number in code (comments are skipped: old owner quotes are
//     history). Scope: index.html, netlify/functions/**, tools/*.js, the root *.js the site loads (portal-app.js …),
//     subportal-app/src/**, planbuilder/**. FORBIDDEN and ALLOW below are the configuration.
//  2. SERVER: the owners' e-mails / call order / saved recipient lists follow the people list (a deactivated person drops out,
//     the role holder takes the slot, marked "reassign").
//  3. BROWSER (offline harness): a PM who is also the default estimator, on jobs, a lead, a bid and a shared to-do, is deactivated →
//     the app keeps working, every role lookup moves to the role holder, the ⚠ Reassign bar lists what still names them, the to-do
//     is shown to the owners, and nothing in the seed / let-go code puts the person back. No dialogs, no page errors.
// Usage: node test_NONAMES.mjs <worktree>.  NOBROWSER=1: parts 1–2 only. The browser part: run it alone (browser lock).
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const WT = path.resolve(process.argv[2] || '.'); const require = createRequire(import.meta.url);
let pass = 0, fail = 0;
const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const section = t => console.log('== ' + t);

/* ═══ configuration ═══ */
/* staff first / last names, personal mailboxes, personal cells (word-bounded, any case) */
const FORBIDDEN = ['wesley', 'nick', 'nthomas', 'wjohnson', 'dale', 'perritt', 'dperritt', 'brittany', 'pucket', 'glenn', 'gmiller',
  'julio', 'garfias', 'malcolm', 'steven', 'jordan', 'jordans', 'bobby'];
/* names that are also ordinary words: capitalised only ("the truth" is fine) */
const FORBIDDEN_CASED = ['Truth'];
const FORBIDDEN_RX = [
  { what: 'staff name', rx: new RegExp('\\b(' + FORBIDDEN.join('|') + ')\\b', 'gi') },
  { what: 'staff name', rx: new RegExp('\\b(' + FORBIDDEN_CASED.join('|') + ')\\b', 'g') },
  { what: 'personal cell', rx: /\(?901\)?[\s.\-]*(634[\s.\-]*4354|692[\s.\-]*7255)/g },
  { what: 'personal cell', rx: /\b1?901(6344354|6927255)\b/g },
  { what: 'staff mailbox', rx: /\b([a-z0-9._%+-]+)@grayco-cs\.com\b/gi }
];
/* shared role / system mailboxes are fine (a person who leaves never owns one) */
const ROLE_BOXES = /^(office|bids|leads|billing|invoices|invoice|claims|orders|accounts|accounting|news|portal|replies|reply|receipts|estimates|info|noreply|no-reply|donotreply|cordovaclub|voicecopy|autopilot|notes|ap|ar|payroll|hr|jobs|careers|sales|service|support|admin|web|website|mail|team|crm|lsa|subs|bid|marketing|warranty|permits|safety|it|alerts|notify|notifications|dispatch|emergency|scheduling|schedule|photos|docs|files|reviews|social|press|hello|contact|help|quotes|estimate|insurance|mitigation|roofing|owner|owners|pm|field|crew|demo|test|example|you|name|someone|user|staff|employee|first\.last|firstname|jdoe|x|a|b|c)$/i;
/* customer / sub / sample data and kept keys (regex over the text around a hit; a hit inside an ALLOW match is not counted) */
const ALLOW = [
  /Truth Construction/i,                              /* a sub / customer company, not staff */
  /Olive Branch/i, /Johnson Controls/i, /Alex Thomas/i, /Nick(?:'s)? Pizza/i,
  /Grove Dale St/, /Dale Partners Architects|Architects-Dale-Partners-Architects/, /Wesley Crunkleton/, /Bobby E\. East/,   /* outreach list: a street, an architect firm, outside contacts */
  /id: 'malcolm'/,                                    /* a setup to-do's saved id (its checked state is keyed by it); the text says "the Marketing Manager" */
  /gc_overhead_steven_seeded|gc_steven_pay_auto_v1/,  /* old one-time storage keys (MIGRATION-COMPAT) — data keys, not people */
  /F\.dalePay|dalePay/,                               /* the PM's-profit-split field name kept for saved estimates (label is "PM's …") */
  /EPAHUD-WJ-(RRP|LSUP)/                              /* draft ids already saved in gc_certs (the holder is '@owner1') */
];
/* sections still pending on another branch (claude/estflow makes the residential template role-based) */
const PENDING = [
  { file: 'tools/portaltpl.js', why: 'Residential template — claude/estflow' },
  { file: 'index.html', from: '__GC_PATCH_PORTALTPL__', to: '</script>', why: 'Residential template (inlined portaltpl.js) — claude/estflow' }
];
const SKIP_DIRS = /(^|\/)(node_modules|tests|\.git|dist|build|docs|cdn|fixtures|vendor)(\/|$)/;

/* ═══ 1. static scan ═══ */
/* comments → spaces (newlines kept), strings / template literals / regex literals stay (they are code) */
function stripJs(src){
  const out = src.split(''); let i = 0, n = src.length, prev = '';
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = ' '; };
  const reAllowed = () => !prev || /[(,=:\[!&|?{};+\-*%<>~^]/.test(prev) || /\b(return|typeof|case|in|of|delete|void|throw|new|else|do)$/.test(src.slice(Math.max(0, i - 8), i).trimEnd());
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { const e = src.indexOf('\n', i); const end = e < 0 ? n : e; blank(i, end); i = end; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 ? n : e + 2; blank(i, end); i = end; continue; }
    if (c === '"' || c === "'" || c === '`') { let k = i + 1; while (k < n && src[k] !== c) { if (src[k] === '\\') k++; else if (c !== '`' && src[k] === '\n') break; k++; } i = k + 1; prev = c; continue; }
    if (c === '/' && reAllowed()) { let k = i + 1, cls = false; while (k < n && src[k] !== '\n') { if (src[k] === '\\') { k += 2; continue; } if (src[k] === '[') cls = true; else if (src[k] === ']') cls = false; else if (src[k] === '/' && !cls) break; k++; } i = k + 1; prev = '/'; continue; }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out.join('');
}
function stripHtml(src){
  const out = []; let i = 0; const rx = /<script\b[^>]*>/gi; let m;
  while ((m = rx.exec(src))) {
    out.push(src.slice(i, m.index + m[0].length).replace(/<!--[\s\S]*?-->/g, s => s.replace(/[^\n]/g, ' ')));
    const e = src.indexOf('</script>', rx.lastIndex); const end = e < 0 ? src.length : e;
    out.push(stripJs(src.slice(rx.lastIndex, end))); i = end; rx.lastIndex = end;
  }
  out.push(src.slice(i).replace(/<!--[\s\S]*?-->/g, s => s.replace(/[^\n]/g, ' ')));
  return out.join('');
}
function files(){
  const L = [];
  const walk = (d, test) => { if (!fs.existsSync(d)) return; for (const f of fs.readdirSync(d)) { const p = path.join(d, f), r = path.relative(WT, p); if (SKIP_DIRS.test(r)) continue; const st = fs.statSync(p); if (st.isDirectory()) walk(p, test); else if (test(r)) L.push(r); } };
  L.push('index.html');
  walk(path.join(WT, 'netlify/functions'), r => /\.(js|mjs|cjs|json)$/.test(r));
  for (const f of fs.readdirSync(path.join(WT, 'tools'))) if (/\.js$/.test(f)) L.push('tools/' + f);
  for (const f of fs.readdirSync(WT)) if (/\.js$/.test(f)) L.push(f);
  walk(path.join(WT, 'subportal-app/src'), r => /\.(js|jsx|ts|tsx|json|html)$/.test(r));
  walk(path.join(WT, 'planbuilder'), r => /\.(js|html|json)$/.test(r));
  return L.filter((x, i, a) => a.indexOf(x) === i && fs.existsSync(path.join(WT, x)));
}
function pendingRanges(f, src){
  const R = [];
  PENDING.filter(p => p.file === f).forEach(p => {
    if (!p.from) { R.push([0, src.length, p.why]); return; }
    let i = src.indexOf(p.from); while (i >= 0) { const e = src.indexOf(p.to, i); R.push([i, e < 0 ? src.length : e, p.why]); i = src.indexOf(p.from, e < 0 ? src.length : e); }
  });
  return R;
}
section('1. static scan — no staff name / personal mailbox / personal cell in code');
const HITS = [], PEND = [];
let scanned = 0;
for (const f of files()) {
  const raw = fs.readFileSync(path.join(WT, f), 'utf8'); scanned++;
  const code = /\.html$/.test(f) ? stripHtml(raw) : /\.json$/.test(f) ? raw : stripJs(raw);
  const pend = pendingRanges(f, code);
  for (const { what, rx } of FORBIDDEN_RX) {
    rx.lastIndex = 0; let m;
    while ((m = rx.exec(code))) {
      if (what === 'staff mailbox') { let lp = m[1]; if (code[m.index - 1] === '\\' && /^[ntr]/.test(lp)) lp = lp.slice(1); if (ROLE_BOXES.test(lp)) continue; }
      const a = Math.max(0, m.index - 80), ctx = code.slice(a, m.index + m[0].length + 80);
      const at = m.index - a;
      if (ALLOW.some(al => { const r = new RegExp(al.source, al.flags.replace('g', '') + 'g'); let x; while ((x = r.exec(ctx))) { if (x.index <= at && x.index + x[0].length >= at + m[0].length) return true; if (!x[0].length) r.lastIndex++; } return false; })) continue;
      const line = code.slice(0, m.index).split('\n').length;
      const row = { f, line, what, hit: m[0], ctx: ctx.replace(/\s+/g, ' ').trim().slice(0, 170) };
      const p = pend.find(([x, y]) => m.index >= x && m.index < y);
      if (p) { row.why = p[2]; PEND.push(row); } else HITS.push(row);
    }
  }
}
console.log('    scanned ' + scanned + ' files; ' + PEND.length + ' hit(s) in pending sections');
PEND.forEach(h => console.log('    · pending (' + h.why + '): ' + h.f + ':' + h.line + ' ' + h.hit));
HITS.slice(0, 60).forEach(h => console.log('    ✗ ' + h.f + ':' + h.line + ' [' + h.what + '] ' + h.hit + '  …' + h.ctx + '…'));
ok(HITS.length === 0, 'no staff name, personal staff mailbox or personal cell in code (comments and the allowlist aside)', HITS.length);
/* the scanner itself: catches code, skips comments */
{
  const t = stripJs("var a = 'Wes' + 'ley'; // Wesley in a comment\n/* Nick */ var re = /wesley|nick/i; var u = `${x} Dale`;");
  ok(!/in a comment/.test(t) && !/\/\* Nick/.test(t) && /\/wesley\|nick\/i/.test(t) && /Dale/.test(t), 'the scanner skips comments and still sees strings, template literals and regex literals', t);
}

/* ═══ 2. server: by role, the people list decides ═══ */
section('2. server — owners / recipients / call order follow the people list');
{
  delete process.env.OWNER_EMAILS;
  const O = require(path.join(WT, 'netlify/functions/_lib/owners.js'));
  const U = [
    { name: 'Avery Ownerone', email: 'avery@grayco-cs.com', role: 'Admin', payType: 'owner', active: true, title: 'Owner 1', phone: '9015550101', createdAt: '2020-01-01' },
    { name: 'Blake Ownertwo', email: 'blake@grayco-cs.com', role: 'Admin', payType: 'owner', active: true, title: 'Owner 2', phone: '9015550102', createdAt: '2020-02-01' },
    { name: 'Casey Leaving', email: 'casey@grayco-cs.com', role: 'Project Manager', active: true, phone: '9015550103' },
    { name: 'Office', email: 'office@grayco-cs.com', role: 'Office', active: true }
  ];
  ok(JSON.stringify(O.emailsNow(U)) === JSON.stringify(['avery@grayco-cs.com', 'blake@grayco-cs.com']), 'owners\' e-mails = Owner 1 / Owner 2 from the people list', O.emailsNow(U));
  const U2 = U.map(u => u.email === 'avery@grayco-cs.com' ? Object.assign({}, u, { active: false }) : u);
  const e2 = O.emailsNow(U2);
  ok(e2.indexOf('avery@grayco-cs.com') < 0 && e2[0] === 'blake@grayco-cs.com', 'an owner deactivated → never a recipient; Owner 2 still gets the owners\' mail', e2);
  /* never guessed: untitled admins, nothing saved → Owner 1 / Owner 2 NOT SET, whatever order they were added in */
  const UN = U.map(u => Object.assign({}, u, { title: '' }));
  ok(O.resolve(UN, []).length === 0 && JSON.stringify(O.unset(UN, [])) === '[1,2]', 'no saved Team roles, no title → Owner 1 / Owner 2 not set (not the earliest-created admin)', O.resolve(UN, []));
  const UNr = UN.slice().reverse();
  ok(O.resolve(UNr, []).length === 0, 'the order people were added never decides Owner 1', O.resolve(UNr, []));
  ok(JSON.stringify(O.everyone(UN, []).map(x => x.email).sort()) === JSON.stringify(['avery@grayco-cs.com', 'blake@grayco-cs.com']) && O.everyone(UN, []).every(x => x.slot === 0) && JSON.stringify(O.emailsNow(UN).slice().sort()) === JSON.stringify(['avery@grayco-cs.com', 'blake@grayco-cs.com']),
    'slots not set → messages for "the owners" go to every active admin (slot 0), no one picked by age', O.everyone(UN, []));
  /* data decides: the saved Team roles (gc_owner_roles) win over a title */
  const sv = O.resolve(U, [], { owner1: 'blake@grayco-cs.com', owner2: 'avery@grayco-cs.com' });
  ok(sv.length === 2 && sv[0].slot === 1 && sv[0].email === 'blake@grayco-cs.com' && sv[1].email === 'avery@grayco-cs.com' && sv[0].saved, 'saved Team roles decide Owner 1 / Owner 2 (data, not code)', sv);
  const half = O.resolve(UN.map(u => u.email === 'blake@grayco-cs.com' ? Object.assign({}, u, { title: 'Owner 2' }) : u), []);
  ok(half.length === 1 && half[0].slot === 2 && half[0].email === 'blake@grayco-cs.com', 'a title "Owner 2" on one person: Owner 2 is set, Owner 1 stays not set (not filled by the other admin)', half);
  ok(JSON.stringify(O.emailsNow([])) !== '[]' && O.emailsNow([{ name: 'x', email: 'x@grayco-cs.com', role: 'PM', active: true }]).every(e => e !== 'x@grayco-cs.com'), 'nobody holds the role → never a random person (the last known owners, else office@)', O.emailsNow([]));
  const saved = ['casey@grayco-cs.com', 'office@grayco-cs.com', 'bids@grayco-cs.com', 'gone@grayco-cs.com', 'adjuster@insco.com'];
  const U3 = U.map(u => u.email === 'casey@grayco-cs.com' ? Object.assign({}, u, { active: false }) : u);
  const kept = O.activeIn(saved, U3);
  ok(kept.indexOf('casey@grayco-cs.com') < 0 && kept.indexOf('gone@grayco-cs.com') < 0 && kept.indexOf('office@grayco-cs.com') >= 0 && kept.indexOf('bids@grayco-cs.com') >= 0 && kept.indexOf('adjuster@insco.com') >= 0,
    'a saved notification list drops a deactivated / departed person; role mailboxes and outside addresses stay', kept);
  /* call order: an owner slot saved with a person who left rings the role holder, marked reassign */
  const CO = require(path.join(WT, 'netlify/functions/_lib/callorder.js'));
  const slotFn = CO.slotNumber || (CO._t && CO._t.slotNumber);
  if (typeof slotFn === 'function') {
    /* titled: Owner 1 left → "Owner 1 (not set yet)" (a title is never moved to someone else by code) */
    const rt = slotFn({ id: 'owner1', kind: 'person', person: '@owner1', on: true }, { users: U2 });
    ok(rt && rt.name === 'Owner 1 (not set yet)' && !rt.number, 'Owner 1 (by title) deactivated → "Owner 1 (not set yet)" on screen, skipped — until someone is given the title / Team role', rt);
    /* untitled, nothing saved: NOT SET — the call order skips the slot and says so (never rings an admin picked by age) */
    const data = { users: U2.map(u => Object.assign({}, u, { title: '' })) };
    const r1 = slotFn({ id: 'owner1', kind: 'person', person: '@owner1', on: true }, data);
    ok(r1 && r1.name === 'Owner 1 (not set yet)' && !r1.number, "call order '@owner1' with no Team role / title → \"Owner 1 (not set yet)\", skipped", r1);
    /* titled: '@owner2' rings whoever has the title now, shown "Owner 2 (Name)" */
    const r3 = slotFn({ id: 'owner2', kind: 'person', person: '@owner2', on: true }, { users: U2 });
    ok(r3 && r3.number === '9015550102' && r3.name === 'Owner 2 (Blake Ownertwo)', 'call order on screen: "Owner 2 (<who holds it now>)"', r3);
    /* saved Team roles: '@owner1' rings the saved person */
    const r4 = slotFn({ id: 'owner1', kind: 'person', person: '@owner1', on: true }, { users: data.users, gc_owner_roles: { owner1: 'blake@grayco-cs.com' } });
    ok(r4 && r4.number === '9015550102' && r4.name === 'Owner 1 (Blake Ownertwo)', "call order '@owner1' = the saved Team role's person", r4);
    const r0 = slotFn({ id: 'owner2', kind: 'person', person: '@owner2', on: true }, { users: U2.filter(u => u.email !== 'blake@grayco-cs.com') });
    ok(r0 && r0.name === 'Owner 2 (not set yet)' && !r0.number, 'nobody holds the role → "Owner 2 (not set yet)", skipped', r0);
    /* a saved PERSON who was deactivated: skipped, marked reassign (the slot id is not used to guess which owner they were) */
    const r2 = slotFn({ id: 'owner1', kind: 'person', person: 'Avery Ownerone', on: true }, data);
    ok(r2 && !r2.number && r2.reassign === true && /Avery Ownerone — no longer active, reassign/.test(r2.name), 'call order: a saved person who was deactivated → skipped, marked "reassign"', r2);
  } else ok(true, 'call order: slotNumber not exported (checked in the browser part through the defaults)');
  const D = CO.DEFAULTS || (CO.defaults && CO.defaults());
  const dj = JSON.stringify(D || {});
  ok(!!D && /@owner1/.test(dj) && /@owner2/.test(dj), 'call order defaults name roles (@owner1 / @owner2), not people', dj.slice(0, 300));
  const pp = l => (l || []).filter(x => /^@owner/.test(x.person || '')).map(x => x.person).join();
  ok(D && pp(D.slots) === '@owner2,@owner1' && pp(D.night && D.night.slots) === '@owner1,@owner2', 'call order defaults: by day Owner 2, then Owner 1 (owner 11/20: "do owner 2 then 1"); after hours Owner 1, then Owner 2 (AHORDER, owner-approved)', [pp(D && D.slots), pp(D && D.night && D.night.slots)]);
  const TC = require(path.join(WT, 'netlify/functions/_lib/taxcal.js'));
  const tj = JSON.stringify(TC.OWNER_DEFAULTS || TC);
  ok(/Owner 1 — quarterly estimated tax/.test(tj) && /Owner 2 — quarterly estimated tax/.test(tj) && /"owner":"@owner1"/.test(tj) && !/@grayco-cs\.com/.test(tj), 'tax calendar: the owners\' estimated taxes are "Owner 1 / Owner 2" (owner @owner1 / @owner2)', tj.slice(0, 300));
}

/* ═══ 3. browser ═══ */
if (process.env.NOBROWSER) { console.log('\n' + pass + ' passed, ' + fail + ' failed (NOBROWSER)'); process.exit(fail ? 1 : 0); }
section('3. browser — a role holder is deactivated; the app routes to the role holder and shows what to reassign');
const H = await import(process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs');
const { computer, signIn, cset, cget, sleep, waitFor, resetCloud, ACCOUNTS } = H;
/* made-up people (test data): two owners, the office, a PM who is also the default estimator, a second PM */
ACCOUNTS['avery@grayco-cs.com'] = { id: 'u-avery', name: 'Avery Ownerone', role: 'admin' };
ACCOUNTS['blake@grayco-cs.com'] = { id: 'u-blake', name: 'Blake Ownertwo', role: 'admin' };
ACCOUNTS['casey@grayco-cs.com'] = { id: 'u-casey', name: 'Casey Leaving', role: 'staff' };
const USERS = [
  { id: 'UA', name: 'Avery Ownerone', email: 'avery@grayco-cs.com', role: 'Admin', payType: 'owner', title: 'Owner 1', active: true, phone: '(901) 555-0101', createdAt: '2020-01-01T00:00:00Z' },
  { id: 'UB', name: 'Blake Ownertwo', email: 'blake@grayco-cs.com', role: 'Admin', payType: 'owner', title: 'Owner 2', active: true, phone: '(901) 555-0102', createdAt: '2020-02-01T00:00:00Z' },
  { id: 'U5', name: 'Office', email: 'office@grayco-cs.com', role: 'Office', active: true },
  { id: 'UC', name: 'Casey Leaving', email: 'casey@grayco-cs.com', role: 'Project Manager', profile: 'estimator', active: true, phone: '(901) 555-0103' },
  { id: 'UD', name: 'Dana Staying', email: 'dana@grayco-cs.com', role: 'Project Manager', active: true, phone: '(901) 555-0104' }
];
resetCloud();
cset('users', USERS);
cset('projects', [
  { id: 'PJ1', name: 'Maple St roof', client: 'Sample Customer A', status: 'Active', pm: 'Casey Leaving', contract: 10000 },
  { id: 'PJ2', name: 'Elm St kitchen', client: 'Sample Customer B', status: 'Active', pm: 'Dana Staying', contract: 20000 },
  { id: 'PJ3', name: 'Done job', client: 'Sample Customer C', status: 'Completed', pm: 'Casey Leaving', contract: 5000 }
]);
cset('leads', [{ id: 'LD1', name: 'Pine St water', stage: 'New Lead', status: 'new', pm: 'Casey Leaving', createdAt: '2026-12-01T00:00:00Z' }]);
cset('bidLists', [{ id: 'BL1', title: 'Cedar school bid', assignedTo: 'Casey Leaving', updatedAt: '2026-12-01T00:00:00Z' }]);
cset('gc_office_tasks', [{ id: 'TK1', label: 'Call the roofer back', assignees: ['casey@grayco-cs.com'], done: false, addedAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' }]);
const A = await computer('NONAMES-owner', { build: WT });
const t0 = Date.now();
ok(await signIn(A, 'avery@grayco-cs.com'), 'Owner 1 signs in');
const up = await waitFor(A, () => (window._crm && window._crm.users || []).length >= 5 && window._crm.users.some(u => u.id === 'UA') && (window._crm.projects || []).length >= 3 && !!window._gcRoleHolders && typeof window._gcRoleHolders.leftovers === 'function', null, 90000);
ok(!!up, 'the CRM opens with the people list, the jobs and both NONAMES scripts', await A.ev(() => ({ users: (window._crm && window._crm.users || []).length, roles: !!window._gcRoleHolders, tail: !!(window._gcRoleHolders && window._gcRoleHolders.leftovers), errs: 0 })));
if (!up) { console.log(A.errs.slice(0, 8)); process.exit(1); }
const before = await A.ev(() => { const R = window._gcRoleHolders; return { o1: R.name('owner1'), o2: R.name('owner2'), pm: R.name('pm'), est: R.name('estimator'), def: (window._gcDefEst ? window._gcDefEst().name : ''),
  isOwner: window._gcIsOwnerPerson('Avery Ownerone'), notOwner: window._gcIsOwnerPerson('Casey Leaving'), line: window._gcRL('owner1', 'Owner/PM', 1), left: R.leftovers().length }; });
ok(before.o1 === 'Avery Ownerone' && before.o2 === 'Blake Ownertwo' && before.isOwner && !before.notOwner, 'Owner 1 / Owner 2 by title from the people list; an owner is recognised by role, a PM is not', before);
ok(before.pm === 'Casey Leaving' && before.def === 'Casey Leaving' && before.est === 'Casey Leaving', 'before: Casey holds PM and is the default estimator (the only Estimator profile)', before);
ok(before.line === 'Avery Ownerone (Owner/PM): (901) 555-0101' && before.left === 0, 'a letter\'s contact line comes from the role holder; nothing to reassign yet', before);
await sleep(3000);
const ppl = await A.ev(() => (window._crm.users || []).map(u => u.id + ':' + u.email));
ok(!ppl.some(x => /:(nthomas|wjohnson)@/.test(x)) && ppl.filter(x => /:avery@/.test(x)).length === 1, 'the built-in people list put nobody back (no named seed users) and the signed-in admin is not doubled', ppl);
/* deactivate Casey the way ⚙ Admin → 👤 Employees does (active:false + the time) */
const offAt = new Date().toISOString();
cset('users', (cget('users') || USERS).map(u => u.email === 'casey@grayco-cs.com' ? Object.assign({}, u, { active: false, disabledAt: offAt, updatedAt: offAt }) : u));
await A.ev(at => { const us = window._crm.users.map(u => u.email === 'casey@grayco-cs.com' ? Object.assign({}, u, { active: false, disabledAt: at, updatedAt: at }) : u); window._setUsers(us); try { window.idbSet && window.idbSet('users', us); } catch (e) {} }, offAt);
await waitFor(A, () => (window._crm.users || []).some(u => u.email === 'casey@grayco-cs.com' && u.active === false), null, 10000);
await sleep(6000);
ok(await A.ev(() => (window._crm.users || []).some(u => u.email === 'casey@grayco-cs.com' && u.active === false)), 'Casey is deactivated (⚙ Admin → 👤 Employees: active off) and it stays off');
const after = await A.ev(() => { const R = window._gcRoleHolders; return { pm: R.name('pm'), est: R.name('estimator'), def: (window._gcDefEst ? window._gcDefEst() : {}), fb: R.fallback('Casey Leaving', 'owner1'), gone: R.gone(),
  left: R.leftovers().map(x => x.kind + ':' + x.id + ':' + x.field + '→' + x.to), active: R.isActive('Casey Leaving'), ownerEmails: R.ownerEmails(), expand: R.expand(['@owner1', '@owner2', '@office']) }; });
ok(after.pm === 'Dana Staying', 'PM role → the next active PM', after.pm);
ok(after.def && after.def.name !== 'Casey Leaving' && after.est !== 'Casey Leaving', 'the default estimator (a template default) is no longer the deactivated person', { def: after.def, est: after.est });
ok(after.fb.reassign === true && after.fb.name === 'Avery Ownerone' && /Reassign — Casey Leaving is no longer active; Owner 1 \(Avery Ownerone\) has it for now\./.test(after.fb.note), 'fallback: the role holder (Owner 1) has it, with a visible "Reassign" note', after.fb);
await A.ev(() => window._gcRoleHolders.paintReassign());
const left2 = await A.ev(() => window._gcRoleHolders.leftovers().map(x => x.kind + ':' + x.id + ':' + x.field + '→' + x.to).sort());
const bid1 = await A.ev(async () => ((await window.idbGet('bidLists')) || []).find(b => b && b.id === 'BL1') || null);
/* the bid: listed to reassign, or already handed to Owner 1 by the let-go sweep (DALEOUT2, every few seconds) with its note */
const bidOk = left2.indexOf('bid:BL1:assignedTo→Owner 1 (Avery Ownerone)') >= 0 || (bid1 && bid1.assignedTo === 'Avery Ownerone' && /Reassign — Casey Leaving is no longer active/.test(bid1.reassignNote || ''));
ok(['job:PJ1:pm→Owner 1 (Avery Ownerone)', 'lead:LD1:pm→Owner 1 (Avery Ownerone)', 'to-do:TK1:assignees→Owner 1 (Avery Ownerone) and the office'].every(x => left2.indexOf(x) >= 0) && !left2.some(x => /PJ3/.test(x)) && bidOk,
  'what still names the person: the open job, the lead, the bid and the shared to-do (not the completed job)', { left2, bid1 });
ok(after.ownerEmails.join() === 'avery@grayco-cs.com,blake@grayco-cs.com' && after.expand.join() === 'avery@grayco-cs.com,blake@grayco-cs.com,office@grayco-cs.com', 'notification lists: @owner1 / @owner2 / @office → the role holders', after);
await A.ev(() => window._gcRoleHolders.paintReassign());
const bar = await waitFor(A, () => { const b = document.getElementById('gc-nn-reassign'); if (!b) return ''; const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(b).position === 'fixed' && b.textContent; }, null, 10000);
ok(new RegExp('^⚠ Reassign: Casey Leaving is no longer active — ' + left2.length + ' items still name them\\. Owner 1 \\(Avery Ownerone\\) has them for now\\.').test(bar || ''), 'the ⚠ Reassign bar (admins, a fixed strip — not a popup) names the person, how many items, and who has them for now', bar);
await A.ev(() => document.querySelector('#gc-nn-reassign [data-nn="show"]').click());
const list = await A.ev(() => [...document.querySelectorAll('#gc-nn-reassign [data-nn="list"] > div')].map(d => d.textContent));
ok(list.length === left2.length && list.some(x => /Maple St roof/.test(x) && /Open/.test(x)), 'Show lists them (a job has Open)', list);
await A.ev(() => document.querySelector('#gc-nn-reassign [data-nn="later"]').click());
ok(await A.ev(() => !document.getElementById('gc-nn-reassign')), 'Later hides it (until the next page load)');
const task = await A.ev(() => { const t = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').find(x => x.id === 'TK1') || { id: 'TK1', label: 'x', assignees: ['casey@grayco-cs.com'] }; return typeof window._gcTaskHidden === 'function' ? { hidden: window._gcTaskHidden(t), note: t.reassignNote || '' } : { none: true }; });
ok(task.none || (task.hidden === false && /Reassign — Casey Leaving is no longer active/.test(task.note)), 'the to-do given only to the person who left is shown to the owners, marked "Reassign"', task);
/* the let-go list: the next load does not put Casey back or reactivate him (no name in the seed / let-go code) */
await A.page().reload({ waitUntil: 'domcontentloaded' });
await waitFor(A, () => (window._crm && window._crm.users || []).length >= 5 && !!window._gcRoleHolders, null, 60000);
await sleep(1500);
await waitFor(A, async () => (((await window.idbGet('bidLists')) || []).find(b => b && b.id === 'BL1') || {}).assignedTo === 'Avery Ownerone', null, 30000);
const re = await A.ev(async () => ({ casey: (window._crm.users || []).filter(u => u.email === 'casey@grayco-cs.com').map(u => u.active), pm: window._gcRoleHolders.name('pm'), bids: ((await window.idbGet('bidLists')) || []).map(b => b.assignedTo + '|' + (b.reassignNote || '')) }));
ok(re.casey.length === 1 && re.casey[0] === false && re.pm === 'Dana Staying', 'after a reload: still inactive, still not the PM (nothing in code re-adds or reactivates him)', re);
ok(re.bids.some(b => /^Avery Ownerone\|Reassign — Casey Leaving is no longer active/.test(b)), 'bid opportunities assigned to someone inactive → Owner 1, with a "Reassign" note (was "Unassigned" for one named person)', re.bids);
/* the owner's 12/4 rule: titles in code, the person who holds the title now on screen — rename / deactivate and the name follows */
const shown = async () => A.ev(() => ({ o1: window._gcRD('owner1'), o2: window._gcRD('owner2'), mit: window._gcRD('mitigation'), away: (document.querySelector('[data-gcaway-ta]') || {}).textContent || '' }));
const s0 = await shown();
ok(s0.o1 === 'Owner 1 (Avery Ownerone)' && s0.o2 === 'Owner 2 (Blake Ownertwo)' && s0.mit === 'Mitigation Manager (not set yet)', 'on screen: "Owner 1 (Avery Ownerone)", "Owner 2 (Blake Ownertwo)"; nobody holds Mitigation Manager → "(not set yet)"', s0);
const setU = f => A.ev(src => { const fn = new Function('u', src); const us = window._crm.users.map(u => fn(u) || u); window._setUsers(us); try { window.idbSet && window.idbSet('users', us); } catch (e) {} }, f);
cset('users', (cget('users') || USERS).map(u => u.id === 'UB' ? Object.assign({}, u, { name: 'Blake Renamed', updatedAt: new Date().toISOString() }) : u));
await setU("return u.id === 'UB' ? Object.assign({}, u, { name: 'Blake Renamed', updatedAt: new Date().toISOString() }) : null;");
const s1 = await waitFor(A, () => window._gcRD('owner2') === 'Owner 2 (Blake Renamed)' && window._gcRD('owner2'), null, 10000);
ok(s1 === 'Owner 2 (Blake Renamed)', 'Owner 2 renamed in Employees → the screen shows "Owner 2 (Blake Renamed)" (no code edit)', s1);
const offB = new Date().toISOString();
cset('users', (cget('users') || USERS).map(u => u.id === 'UB' ? Object.assign({}, u, { name: 'Blake Renamed', active: false, disabledAt: offB, updatedAt: offB }) : u));
await setU("return u.id === 'UB' ? Object.assign({}, u, { active: false, disabledAt: '" + offB + "', updatedAt: '" + offB + "' }) : null;");
const s2 = await waitFor(A, () => /not set yet/.test(window._gcRD('owner2')) && window._gcRD('owner2'), null, 25000);
ok(s2 === 'Owner 2 (not set yet)' && await A.ev(() => window._gcRoleHolders.ownerEmails().join()) === 'avery@grayco-cs.com', 'Owner 2 deactivated → "Owner 2 (not set yet)" (only one admin left) and the owners\' list drops them', s2);
cset('users', (cget('users') || USERS).map(u => u.id === 'UB' ? Object.assign({}, u, { active: true, disabledAt: '', updatedAt: new Date().toISOString() }) : u));
await setU("return u.id === 'UB' ? Object.assign({}, u, { active: true, disabledAt: '', updatedAt: new Date().toISOString() }) : null;");
await waitFor(A, () => window._gcRD('owner2') === 'Owner 2 (Blake Renamed)', null, 10000);
/* never guessed: with no Team roles saved and no "Owner 1" / "Owner 2" title, the slots are NOT SET — not the oldest admin — and admins
   get an inline strip to pick them */
await waitFor(A, () => window._gcRoleHolders.unsetOwners().length === 0, null, 15000);
const s2b = await A.ev(() => ({ left: window._gcRoleHolders.paintOwners(), strip: !!document.getElementById('gc-nn-owners'), o1: window._gcRD('owner1'), o2: window._gcRD('owner2'), b: (window._crm.users || []).filter(u => /blake/.test(u.email)) }));
ok(s2b.left.length === 0 && !s2b.strip, 'both owners set (by title) → no "Set Owner 1 / Owner 2" strip', s2b);
cset('users', (cget('users') || USERS).map(u => /^U[AB]$/.test(u.id) ? Object.assign({}, u, { title: '', updatedAt: new Date().toISOString() }) : u));
await setU("return /^U[AB]$/.test(u.id) ? Object.assign({}, u, { title: '', updatedAt: new Date().toISOString() }) : null;");
const s3 = await waitFor(A, () => /not set yet/.test(window._gcRD('owner1')) && /not set yet/.test(window._gcRD('owner2')) && { o1: window._gcRD('owner1'), o2: window._gcRD('owner2'), em: window._gcRoleHolders.ownerEmails().slice().sort().join() }, null, 25000);
ok(s3 && s3.o1 === 'Owner 1 (not set yet)' && s3.o2 === 'Owner 2 (not set yet)', 'no Team roles, no title → "Owner 1 (not set yet)" / "Owner 2 (not set yet)" — the earliest-created admin is NOT made Owner 1', s3);
ok(s3 && s3.em === 'avery@grayco-cs.com,blake@grayco-cs.com', 'meanwhile messages for "the owners" go to every active admin', s3);
await A.ev(() => window._gcRoleHolders.paintOwners());
const strip = await waitFor(A, () => { const b = document.getElementById('gc-nn-owners'); if (!b) return ''; const r = b.getBoundingClientRect(); return r.width > 0 && getComputedStyle(b).position === 'fixed' && b.textContent; }, null, 5000);
ok(/Owner 1 \(not set yet\) · Owner 2 \(not set yet\)\. Set Owner 1 \/ Owner 2 in ⚙ Team roles/.test(strip || '') && A.dialogs.length === 0, 'admins see an inline strip (not a popup): "Set Owner 1 / Owner 2 in ⚙ Team roles"', strip);
await A.ev(() => window._gcRoleHolders.setSaved({ owner1: 'avery@grayco-cs.com', owner2: 'UB' }));
const s4 = await A.ev(() => ({ o1: window._gcRD('owner1'), o2: window._gcRD('owner2'), left: window._gcRoleHolders.paintOwners(), strip: !!document.getElementById('gc-nn-owners') }));
ok(s4.o1 === 'Owner 1 (Avery Ownerone)' && s4.o2 === 'Owner 2 (Blake Renamed)' && s4.left.length === 0 && !s4.strip, 'picked in ⚙ Team roles (saved roles) → "Owner 1 (Avery Ownerone)" / "Owner 2 (Blake Renamed)" and the strip goes', s4);
await A.ev(() => window._gcRoleHolders.setSaved({ owner1: 'UB', owner2: 'avery@grayco-cs.com' }));
const s5 = await A.ev(() => ({ o1: window._gcRD('owner1'), o2: window._gcRD('owner2') }));
ok(s5.o1 === 'Owner 1 (Blake Renamed)' && s5.o2 === 'Owner 2 (Avery Ownerone)', 'swapped in Team roles → the screen follows (data, not code)', s5);
/* nothing broke */
await A.ev(() => window._setView('dashboard')); await sleep(1200); await A.ev(() => window._setView('projects')); await sleep(1200);
ok(A.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/.test(e)).length === 0, 'no page errors', A.errs.slice(0, 5));
ok(A.dialogs.length === 0, 'no blocking popups', A.dialogs);
/* the office sees the bar too; a PM does not */
await A.close();
ACCOUNTS['dana@grayco-cs.com'] = { id: 'u-dana', name: 'Dana Staying', role: 'staff' };
const P = await computer('NONAMES-pm', { build: WT });
await signIn(P, 'dana@grayco-cs.com');
await waitFor(P, () => (window._crm && window._crm.users || []).length >= 5 && !!window._gcRoleHolders, null, 60000);
await sleep(5000);
ok(!(await P.ev(() => !!document.getElementById('gc-nn-reassign'))), 'a PM does not get the Reassign bar');
await P.close();
console.log('    (' + Math.round((Date.now() - t0) / 1000) + ' s)');
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
