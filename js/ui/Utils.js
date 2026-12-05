// js/ui/Utils.js
// Utilidades pequeñas que comparten UI.js y ModalManager.js (así ninguno importa al otro).

/** Nombres de meses: cortos (mapa de calor, fechas) y completos (saludo, detalle del día). */
export const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const MESES_COMPLETOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Escapa texto para insertarlo de forma segura en HTML. */
export function escapeHtml(texto) {
  const div = document.createElement('div');
  div.textContent = texto;
  return div.innerHTML;
}

/** Escapa texto para usarlo dentro de una expresión regular. */
export function escapeRegExp(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
