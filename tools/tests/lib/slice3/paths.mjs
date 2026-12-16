// tools/tests/lib/slice3/paths.mjs — where the offline tests find their libraries and write their screenshots.
// Replaces the old session-folder paths (/tmp/claude-0/.../scratchpad/...), which are gone after a session ends.
//   · libraries: the repo's vendored copies (vendor/ at the repo root) or the test-only copies in tools/tests/lib/slice3/vendor
//     (jsPDF 2.5.1, html2pdf.js 0.10.1, pdf.js 3.11.174, jsQR 1.4.0 — same versions the CRM loads from the CDN);
//     Playwright from NODE_PATH (/opt/node22/lib/node_modules).
//   · output (screenshots): a folder under os.tmpdir().
import os from 'os';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../../../..');
export const VENDOR = path.join(HERE, 'vendor');
export const JSZIP = path.join(REPO, 'vendor/jszip-3.10.1.min.js');
export const PDFLIB = path.join(REPO, 'vendor/pdf-lib-1.17.1.min.js');
export const JSPDF = path.join(VENDOR, 'jspdf.umd.min.js');
export const H2P = path.join(VENDOR, 'html2pdf.bundle.min.js');
export const PDFJS_DIR = path.join(VENDOR, 'pdfjs-3.11.174');   // pdf.min.js + pdf.worker.min.js
export const JSQR = path.join(VENDOR, 'jsQR.js');
export const NODE_MODULES = (process.env.NODE_PATH || '/opt/node22/lib/node_modules').split(path.delimiter)[0];
export const PLAYWRIGHT = path.join(NODE_MODULES, 'playwright');
export function shots(name){ const d = path.join(os.tmpdir(), 'gc-test-shots', name || 'misc'); fs.mkdirSync(d, { recursive: true }); return d; }
