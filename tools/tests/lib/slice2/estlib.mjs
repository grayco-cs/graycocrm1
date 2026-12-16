// The 📐 Estimate Builder opened fresh, as the estimator does (+ New estimate): stands in for the old session folder's wEST/estlib.mjs.
// A = a harness computer (lib/wN/harness_N.mjs), signed in on a desktop. Resolves once the builder's lines table and its globals
// (lines, addNewSlot, jobMult) are ready.
export async function openBuilder(A, pid){
  const p = A.page();
  await p.waitForFunction(() => !!(window._gcEST3 && window._gcEST3.newEst) && typeof window._setView === 'function', null, { timeout: 45000 });
  await p.evaluate(pid => window._gcEST3.newEst(pid || ''), pid || '');
  await p.waitForFunction(() => !!document.getElementById('est-lines') && !!document.getElementById('nl-desc') && typeof window.addNewSlot === 'function'
    && typeof lines !== 'undefined' && typeof jobMult !== 'undefined', null, { timeout: 45000 });
  await new Promise(r => setTimeout(r, 800));
  return true;
}
