// js/ui/Icons.js
// Iconos SVG minimalistas de trazo fino (stroke="currentColor").
// Cada clave de ICONOS guarda solo el contenido interno del <svg>; icono() lo envuelve.
// Las claves de rangos (inicio, impulso, constancia...) coinciden con "icono" en Habito.js.

import { MINIMO_DIARIO } from '../ProgresoManager.js';

export const ICONOS = {
  // Interfaz
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  lifebuoy: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="m5.6 5.6 3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  pencil: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
  note: '<path d="M5 4h14v12l-5 5H5V4Z"/><path d="M14 21v-5h5"/>',
  shield: '<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6l-7-3Z"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>',
  // Pestañas y economía (v2.1)
  listCheck: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="m3.5 6 1.3 1.3L7 5M3.5 12l1.3 1.3L7 11M3.5 18l1.3 1.3L7 17"/>',
  vault: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 8.5v1.2M12 14.3v1.2M8.5 12h1.2M14.3 12h1.2"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M9.8 10c0-1 1-1.6 2.2-1.6s2.2.6 2.2 1.6-1 1.3-2.2 1.6-2.2.6-2.2 1.6 1 1.6 2.2 1.6 2.2-.6 2.2-1.6"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>',
  // Reloj
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  hourglass: '<path d="M6 3h12M6 21h12M7 3v4l5 5-5 5v4M17 3v4l-5 5 5 5v4"/>',
  stopwatch: '<circle cx="12" cy="13" r="8"/><path d="M12 13V9M10 2h4M12 2v3"/>',
  // Momento del día (saludo)
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  sunset: '<path d="M17 18a5 5 0 0 0-10 0"/><path d="M12 9v2M4.2 11.2l1.4 1.4M1 18h2M21 18h2M18.4 12.6l1.4-1.4M2 22h20"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"/>',
  // Racha y rangos (las claves coinciden con "icono" en Habito.js)
  flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.5 1 2 2 2-.5-3 0-5 1-8Z"/>',
  sinrango: '<circle cx="12" cy="12" r="7" stroke-dasharray="2 3"/>',
  inicio: '<rect x="8" y="8" width="8" height="8" rx="1.5"/>',
  impulso: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  constancia: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.5 1 2 2 2-.5-3 0-5 1-8Z"/>',
  consolidado: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".5"/>',
  disciplina: '<path d="M13 3 5 13h6l-1 8 8-10h-6l1-8Z"/>',
  dominio: '<path d="M12 3 21 12 12 21 3 12 12 3Z"/>',
  maestria: '<path d="M12 3 14.5 9.5 21 12 14.5 14.5 12 21 9.5 14.5 3 12 9.5 9.5 12 3Z"/>'
};

/** Devuelve el SVG (como texto) de un icono. Hereda el color del texto con currentColor. */
export function icono(nombre, tam = 18) {
  return `<svg class="icono" viewBox="0 0 24 24" width="${tam}" height="${tam}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[nombre] || ''}</svg>`;
}

/** Hoguera según los puntos de HOY: apagada, activa (mínimo) o intensa (más del mínimo). */
export function hoguera(puntos, tam = 40) {
  const estado = puntos > MINIMO_DIARIO ? 'intensa' : puntos === MINIMO_DIARIO ? 'activa' : 'apagada';
  const llama = {
    apagada: '<path d="M12 14c-2-2 2-3 0-6" stroke="#8A7F6E" stroke-width="1.4" fill="none"/>',
    activa: '<path d="M12 6c1 3 4 4 4 7a4 4 0 0 1-8 0c0-2 1-3 2-3 0 1 .5 1.500 1.500 1.500C11 9 11 8 12 6Z" fill="#D9A441"/>',
    intensa: '<path d="M12 1c1 4 7 6 7 12a7 6 0 0 1-14 0c0-3 1-5 3-6 0 2 1 3 2 3-1-4 0-6 2-9Z" fill="#E8682F"/><path d="M12 10c2 2 3 3 3 5a3 3 0 0 1-6 0c0-2 2-3 3-5Z" fill="#FFD166"/>'
  }[estado];
  return `<svg viewBox="0 0 24 24" width="${tam}" height="${tam}" role="img" aria-label="Hoguera ${estado}"><title>Hoguera ${estado}</title>${llama}<path d="M5 19l14 3M19 19L5 22" stroke="#9A6B45" stroke-width="2.2" stroke-linecap="round"/></svg>`;
}
