// test_COTEXT.mjs <build-dir> [pictures] — the "Add Change Order" form (12/25): what a person types can be read (it was white on white), computer and phone.
import { H, P, part, ok, open, sleep, iso, day } from './wholepath_world.mjs';
await part('COTEXT', '', async () => {
  H.cset('projects', [{ id: 'PRJ_T_1', name: 'Nora One', client: 'Nora One', address: '14 Sample Ave, Memphis, TN 38104', autoPO: 'B5801', status: 'active', type: 'Residential Reno', contract: 6000, pm: P.pm[1], startDate: day(0), createdAt: iso(-1), updatedAt: iso(-1) }]);
  for (const phone of [false, true]) {
    const w = phone ? 'phone' : 'computer', c = await open('office', { phone }); await sleep(2500);
    await c.act(() => { window.gcAddCO.open('PRJ_T_1', 'Nora One', 'B5801', 'Nora One', ''); const v = { date: '2027-01-05', amt: '3400', desc: 'Two more outlets', reason: 'Owner request', notes: 'By the window', sigpm: 'Oscar Office', sigcust: 'Nora One' };
      Object.keys(v).forEach(k => { const e = document.getElementById('gc-co-' + k); if (e) __setv(e, v[k]); }); try { window.gcAddCO.updateThreshold(); } catch (e) {} }); await sleep(900); await c.shot('cotext_' + w);
    const r = await c.ev(() => { const num = x => (x.match(/[\d.]+/g) || []).map(Number), lum = a => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(a[0]) + 0.7152 * f(a[1]) + 0.0722 * f(a[2]); };
      const back = e => { for (; e; e = e.parentElement) { const b = num(getComputedStyle(e).backgroundColor); if (b.length === 3 || b[3] > 0.99) return b; } return [255, 255, 255]; };
      return [...document.querySelectorAll('#gc-addco-overlay input:not([type=file]):not([type=checkbox]),#gc-addco-overlay select,#gc-addco-overlay textarea,#gc-addco-overlay button')].filter(e => e.getClientRects().length).map(e => { const s = getComputedStyle(e), a = lum(num(s.color)), b = lum(back(e)); return { id: e.id || e.textContent.trim(), n: +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(1) }; }); });
    ok(w + ': every field and button of the form is there', r.length >= 9 && ['gc-co-amt', 'gc-co-desc', 'gc-co-sigpm'].every(i => r.some(x => x.id === i)), r);
    ok(w + ': every typed text and button can be read (contrast 4.5 or more)', r.every(x => x.n >= 4.5), r.filter(x => x.n < 4.5)); await c.done(); }
});
