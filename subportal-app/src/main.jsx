import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { api, reportError } from './auth.js';

/* patch BIDSITEOK: an uncaught error anywhere on the page is reported to GrayCo (once each; see auth.js reportError) */
try {
  window.addEventListener('error', e => { reportError('error', { message: (e && (e.message || (e.error && e.error.message))) || 'error', where: String((e && e.filename) || '').split('/').pop() + (e && e.lineno ? ':' + e.lineno : '') }); });
  window.addEventListener('unhandledrejection', e => { const r = e && e.reason; if (r && r.reported) return; reportError('error', { message: 'Unhandled: ' + String((r && (r.message || r)) || 'rejection'), where: 'promise' }); });
  window.__gcBidsApi = api;   /* the page's own function call (support / tests) — signed in as this person, nothing more */
} catch (e) { /* ignore */ }

createRoot(document.getElementById('root')).render(<App />);
