// test_COSENDREAL.mjs <build-dir> [pictures] (patch OWNSAVE): the PM's "Save & Send to Customer" on the job through the real server code, not a stand-in.
//   1  he reads the window first: his own save is in the cloud by then, with a due date, terms and a time his screen does not have. It goes, once, with the invoice.
//   2  somebody in the office changes the amount while his window is open: the stop, nothing goes, the office's amount stays; closed and opened again
//      he sees the new amount, and that is what goes.
// Made-up people only.
import { H, P, SENT, part, ok, open, rows, until, sleep, sentTo, iso, day } from './wholepath_world.mjs';
await part('COSENDREAL', '', async () => {
  const J = 'PRJ_TEST_1', ML = 'nora@example.test'; H.cset('projects', [{ id: J, name: 'Nora Newcomb', client: 'Nora Newcomb', clientEmail: ML, clientPhone: '9015550201', address: '22 Sample Ave, Memphis, TN 38104', autoPO: 'B5393', status: 'active', type: 'Residential Reno', contract: 6000, pm: P.pm[1], startDate: day(0), endDate: day(20), created: day(-2), createdAt: iso(-2), updatedAt: iso(-1) }]);
  const c = await open('pm'), win = () => c.ev(() => (document.getElementById('gc-is') || { innerText: '' }).innerText.replace(/\s+/g, ' ')), of = a => rows('invs').find(x => x.pid === J && +x.amt === a), mails = () => sentTo(ML).length;
  const make = async (a, d) => { await until(() => c.ev(() => !!document.getElementById('gc-pi-amt')), 20000); await c.act(v => { const s = (i, x) => __setv(document.getElementById(i), x); s('gc-pi-type', 'Draw 1'); s('gc-pi-amt', v[0]); s('gc-pi-desc', v[1]); }, [String(a), d]); await c.tap('text=📧 Save & Send to Customer'); await until(() => of(a) && of(a).updatedAt && of(a).dueDate, 40000); await sleep(4000); };
  const send = async () => { await c.act(() => document.querySelector('#gc-is [data-is="send"]').click()); await sleep(6000); };
  await c.tap('main >> text="Nora Newcomb"'); await sleep(3000); await c.press('Invoices & Payments$'); await sleep(3000);
  const ty = await c.ev(() => { const l = () => [...document.getElementById('gc-pi-type').options].map(o => o.value); return l(); }); ok('a job without insurance: a new invoice does not start on "Deductible" (it is still in the list)', ty[0] === 'Draw 1' && ty.includes('Deductible') && ty.length === 12, ty);   /* patch INVTYPE */
  await make(4000, 'Tile work, first part'); ok('his own save is in the cloud before he presses Send', !!of(4000) && !!of(4000).updatedAt, of(4000)); await send();
  const w1 = await win(); await until(() => mails() === 1, 20000); ok('it goes: one e-mail with the invoice attached (today a page she opens, with Download PDF in it)', mails() === 1 && (sentTo(ML)[0].files || []).some(f => /^Invoice-.*\.(pdf|html)$/i.test(f)), [w1, sentTo(ML).map(x => [x.subject, x.files])]);
  await until(() => /sent/i.test((of(4000) || {}).status), 30000); ok('the window closes and the invoice says Sent, by him', !w1 && /sent/i.test(of(4000).status) && of(4000).sentBy === P.pm[1], [w1, of(4000)]); ok('one invoice in the list', rows('invs').filter(x => x.pid === J).length === 1, rows('invs').length);
  await make(800, 'Second part'); const at = new Date(Date.parse(of(800).updatedAt) + 2000).toISOString(); H.cset('invs', rows('invs').map(x => +x.amt === 800 ? Object.assign({}, x, { amt: 700, updatedAt: at, savedAt: at }) : x)); await send();
  const w2 = await win(); ok('the office changed the amount meanwhile: the stop, in plain words', /changed on another computer/.test(w2), w2); ok('… nothing went, and the office\'s amount stays', mails() === 1 && !!of(700) && !of(800) && !/sent/i.test(of(700).status), [mails(), rows('invs').map(x => [x.amt, x.status])]); await c.shot('real_stop');
  await c.act(() => document.querySelector('#gc-is [data-is="x"]').click()); await sleep(1500); await c.ev(() => window._gcInvSend.ask(window._crm.invoices.find(x => x.desc === 'Second part').id)); await sleep(1500); const w3 = await win(); ok('closed and opened again: he sees the new amount', /700\.00/.test(w3), w3);
  if (/700\.00/.test(w3)) { await send(); await until(() => mails() === 2, 20000); ok('… and his Send goes, with that amount', mails() === 2 && !!of(700) && !of(800), [await win(), mails(), rows('invs').map(x => [x.amt, x.status])]); }
  ok('no text', !SENT.some(x => x.ch === 'text' && /5550201/.test(x.to)), 1); await c.done();
});
