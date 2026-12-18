// patch PASCAL3D: the 🧊 3D model page. guard.js is imported first so nothing can reach another site before it is in place.
import './guard.js';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { addCollection } from '@iconify/react';
import ICONS from 'virtual:p3d-icons';
import { Boot } from './Boot.jsx';

/* the menu icons ship inside the page (see vite.config.js offlineIcons) — nothing is fetched from an icon service */
ICONS.forEach((set) => addCollection(set));

createRoot(document.getElementById('root')).render(<Boot />);
