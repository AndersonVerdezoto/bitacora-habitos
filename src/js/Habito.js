// js/Habito.js
// Un hábito (o una adicción en modo privado). Hereda de Actividad.
// No toca el DOM. Los iconos de los rangos se identifican con una "clave"
// y es UI.js quien la convierte en un SVG.

import { Actividad, MODOS_TIEMPO, formatearFecha, hoyStr } from './Actividad.js';

// Se re-exportan para que UI.js y otros archivos sigan importándolos desde aquí.
export { MODOS_TIEMPO, formatearFecha, hoyStr };

/** Valores permitidos por hábito: ligero y estándar. */
export const PUNTOS_HABITO = [5, 10];

/** Rangos según la racha actual (de mayor a menor). */
const RANGOS = [
  { min: 180, icono: 'maestria', label: 'Maestría' },
  { min: 90, icono: 'dominio', label: 'Dominio' },
  { min: 60, icono: 'disciplina', label: 'Disciplina' },
  { min: 30, icono: 'consolidado', label: 'Consolidado' },
  { min: 15, icono: 'constancia', label: 'Constancia' },
  { min: 7, icono: 'impulso', label: 'Impulso' },
  { min: 1, icono: 'inicio', label: 'Inicio' }
];

export class Habito extends Actividad {
  static PREFIJO_ID = 'h';

  /**
   * @param {object} datos
   * @param {string} [datos.emoji]            Emoji que el usuario escribió al inicio del nombre
   * @param {string} datos.color              Color del mapa de calor (hex)
   * @param {string} [datos.fechaCreacion]    "YYYY-MM-DD" (también acepta el nombre antiguo "createdAt")
   * @param {object} [datos.completions]      { "2026-10-03": true }
   * @param {object} [datos.notes]            { "2026-10-03": "texto" }
   * @param {object} [datos.tiempos]          { "2026-10-03": segundos invertidos }
   * (el resto de datos los recibe Actividad: id, nombre, descripcion, etiquetas, modoTiempo, timerMinutos)
   */
  constructor({
    id, nombre, emoji = '', color, createdAt, fechaCreacion,
    completions = {}, notes = {}, timerMinutos = 0,
    descripcion = '', etiquetas = [], modoTiempo, tiempos = {}, puntos = 10
  } = {}) {
    super({ id, nombre, descripcion, etiquetas, modoTiempo, timerMinutos });

    this.emoji = emoji;
    this.color = color;
    this.puntos = PUNTOS_HABITO.includes(Number(puntos)) ? Number(puntos) : 10;
    this.completions = completions || {};
    this.notes = notes || {};
    this.tiempos = tiempos || {};

    // Fecha de creación: si el hábito es antiguo y no la trae, se usa el día más antiguo
    // marcado; si tampoco hay días marcados, se usa hoy.
    const fecha = fechaCreacion || createdAt;
    this.fechaCreacion = /^\d{4}-\d{2}-\d{2}$/.test(fecha || '')
      ? fecha
      : Habito.inferirFechaCreacion(this.completions);

    // El total de Actividad se calcula a partir del registro por día.
    this.tiempoInvertido = this.tiempoTotal();
  }

  /** Fecha más antigua con día marcado, o hoy si no hay ninguno. */
  static inferirFechaCreacion(completions) {
    const fechas = Object.keys(completions || {}).filter(f => completions[f]).sort();
    return fechas[0] || hoyStr();
  }

  // ---------- Nombres alternativos (compatibilidad) ----------

  /** Alias antiguo de fechaCreacion (UI.js y los respaldos viejos usan "createdAt"). */
  get createdAt() { return this.fechaCreacion; }
  set createdAt(valor) { this.fechaCreacion = valor; }

  /** Alias de completions. */
  get dias() { return this.completions; }

  /** Alias de notes. */
  get notas() { return this.notes; }

  // ---------- Candado estricto de fechas ----------

  /**
   * Solo se puede marcar el día de HOY. Bloquea días futuros y también días pasados
   * perdidos, para no fabricar rachas ni farmear Sucres.
   */
  puedeMarcarFecha(fechaStr) {
    return fechaStr === hoyStr();
  }

  // ---------- Días completados ----------

  /** ¿Está completado ese día? */
  estaCompletado(fecha) {
    return !!this.completions[fecha];
  }

  /**
   * Completa el día (por defecto hoy). Método polimórfico de Actividad.
   * @returns {{ok:boolean, recompensa?:{xp:number,sucres:number}, motivo?:string}}
   */
  completar(fecha = hoyStr()) {
    if (!this.puedeMarcarFecha(fecha)) {
      return { ok: false, motivo: 'Solo puedes marcar el día de hoy.' };
    }
    if (this.completions[fecha]) {
      return { ok: false, motivo: 'Hoy ya está completado.' };
    }
    this.completions[fecha] = true;
    return { ok: true, recompensa: this.calcularRecompensa() };
  }

  /**
   * Quita la marca de hoy (por error). Devuelve la recompensa que hay que revertir
   * en ProgresoManager.revertirGanancia().
   * @returns {{ok:boolean, recompensa?:{xp:number,sucres:number}, motivo?:string}}
   */
  desmarcar(fecha = hoyStr()) {
    if (!this.puedeMarcarFecha(fecha)) {
      return { ok: false, motivo: 'Solo puedes desmarcar el día de hoy.' };
    }
    if (!this.completions[fecha]) {
      return { ok: false, motivo: 'Hoy no estaba marcado.' };
    }
    delete this.completions[fecha];
    return { ok: true, recompensa: this.calcularRecompensa() };
  }

  /**
   * Alterna un día (método anterior). Ahora respeta el candado: si la fecha no es hoy,
   * no cambia nada. No da recompensas; para eso usa completar() / desmarcar().
   * @returns {boolean} true si el día queda marcado, false si queda desmarcado.
   */
  marcarDia(fecha) {
    if (!this.puedeMarcarFecha(fecha)) return this.estaCompletado(fecha);
    if (this.completions[fecha]) {
      delete this.completions[fecha];
      return false;
    }
    this.completions[fecha] = true;
    return true;
  }

  /** Chispas que da este hábito. */
  calcularRecompensa() {
    return { puntos: this.puntos };
  }

  // ---------- Notas ----------

  /** Guarda la nota de un día; si el texto queda vacío, la borra. */
  guardarNota(fecha, texto) {
    const limpio = (texto || '').trim();
    if (limpio) this.notes[fecha] = limpio;
    else delete this.notes[fecha];
  }

  obtenerNota(fecha) {
    return this.notes[fecha] || '';
  }

  // ---------- Tiempo invertido ----------

  /** Suma segundos a un día (se acumulan si hay varias sesiones) y al total. */
  registrarTiempo(fecha, segundos) {
    const s = Math.max(0, Math.round(Number(segundos) || 0));
    if (s === 0) return;
    this.tiempos[fecha] = (this.tiempos[fecha] || 0) + s;
    this.sumarTiempo(s);
  }

  /** Segundos invertidos en un día. */
  obtenerTiempo(fecha) {
    return this.tiempos[fecha] || 0;
  }

  /** Segundos invertidos en total. */
  tiempoTotal() {
    return Object.values(this.tiempos).reduce((suma, s) => suma + (Number(s) || 0), 0);
  }

  // ---------- Rachas y rangos ----------

  /** @returns {{actual:number, mejor:number, total:number}} */
  calcularRacha() {
    const hoy = hoyStr();

    // Racha actual: cuenta hacia atrás desde hoy (o desde ayer si hoy aún no se marca).
    let actual = 0;
    const cursor = new Date();
    if (!this.completions[hoy]) cursor.setDate(cursor.getDate() - 1);
    while (this.completions[formatearFecha(cursor)]) {
      actual++;
      cursor.setDate(cursor.getDate() - 1);
    }

    // Mejor racha histórica: recorre las fechas ordenadas y mide tramos consecutivos.
    const fechas = Object.keys(this.completions).filter(f => this.completions[f]).sort();
    let mejor = 0, tramo = 0, previa = null;
    for (const f of fechas) {
      if (previa) {
        const dif = Math.round((new Date(f + 'T00:00:00') - new Date(previa + 'T00:00:00')) / 86400000);
        tramo = dif === 1 ? tramo + 1 : 1;
      } else {
        tramo = 1;
      }
      mejor = Math.max(mejor, tramo);
      previa = f;
    }
    return { actual, mejor, total: fechas.length };
  }

  /** Atajo: racha actual. */
  rachaActual() { return this.calcularRacha().actual; }

  /** Atajo: mejor racha histórica. */
  mejorRacha() { return this.calcularRacha().mejor; }

  /** Rango según la racha actual de este hábito. */
  obtenerRango() {
    return Habito.rangoPara(this.calcularRacha().actual);
  }

  /**
   * Progreso hacia el siguiente rango.
   * @returns {{racha:number, actual:object, siguiente:(object|null), faltan:number, porcentaje:number}}
   *   "siguiente" es null si ya está en el rango máximo.
   */
  progresoRango() {
    const racha = this.calcularRacha().actual;
    const actual = Habito.rangoPara(racha);

    // RANGOS va de mayor a menor: recorremos desde el más bajo y tomamos el primero que aún no se alcanza.
    let siguiente = null;
    for (let i = RANGOS.length - 1; i >= 0; i--) {
      if (RANGOS[i].min > racha) { siguiente = RANGOS[i]; break; }
    }

    const faltan = siguiente ? siguiente.min - racha : 0;
    const porcentaje = siguiente ? Math.min(100, Math.round((racha / siguiente.min) * 100)) : 100;
    return { racha, actual, siguiente, faltan, porcentaje };
  }

  /** Rango para cualquier número de racha. */
  static rangoPara(racha) {
    for (const r of RANGOS) if (racha >= r.min) return r;
    return { min: 0, icono: 'sinrango', label: 'Sin rango' };
  }
}
