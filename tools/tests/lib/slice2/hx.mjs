// harness_N plus the small helpers some older tests imported from harnesses that are gone (made-up data only).
export * from '../wN/harness_N.mjs';
import * as H from '../wN/harness_N.mjs';
import { seedRows } from './mirror_seed.mjs';
/* mclick(page, selector | Locator): scroll into view and click (falls back to element.click()); true when something was clicked */
export async function mclick(p, target){
  let loc = typeof target === 'string' ? p.locator(target).first() : target;
  if (!loc) return false;
  try { if (!(await loc.count())) return false; } catch (e) { return false; }
  await loc.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
  try { await loc.click({ timeout: 5000 }); }
  catch (e) { try { await loc.evaluate(el => el.click()); } catch (e2) { return false; } }
  return true;
}
/* seedMadeUp(opts): the made-up company rows (mirror_seed.mjs) into the mocked cloud; replaces the old seedCloudFromBackup(<company backup>) */
export function seedMadeUp(opts){ for (const r of seedRows(opts)) H.cset(r.key, r.value); }
