// js/ui/Utils.js
// Utilidades pequeñas y puras que comparten UI.js, ModalManager.js y las vistas (así ninguno importa al otro).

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

/** "2026-12-03" -> "3 dic". */
export function fechaCorta(iso) {
  const [, m, d] = String(iso).split('-');
  if (!m || !d) return '';
  return `${Number(d)} ${MESES[Number(m) - 1]}`;
}

/** "+15 XP · +15 Sucres" (y "¡Nivel 3!" si subió de nivel). */
export function textoGanancia(g) {
  let texto = `+${g.xp} XP · +${g.sucres} Sucres`;
  if (g.subioNivel) texto += ` · ¡Nivel ${g.nivelDespues}!`;
  return texto;
}

/** "Desmarcado · −15 XP · −15 Sucres" (y el nivel si bajó). */
export function textoReversion(g, prefijo) {
  let texto = `${prefijo} · −${g.xp} XP · −${g.sucres} Sucres`;
  if (g.bajoNivel) texto += ` · Nivel ${g.nivelDespues}`;
  return texto;
}
