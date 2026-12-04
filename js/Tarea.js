// js/Tarea.js
// Tarea puntual (se hace una vez y listo). Hereda de Actividad.
// No toca el DOM ni el almacenamiento.

import { Actividad, hoyStr } from './Actividad.js';

/** Prioridades válidas, de menor a mayor. */
export const PRIORIDADES = ['baja', 'media', 'alta'];

const RECOMPENSA_NORMAL = { xp: 10, sucres: 10 };
const RECOMPENSA_ALTA = { xp: 20, sucres: 20 };

export class Tarea extends Actividad {
  static PREFIJO_ID = 't';

  /**
   * @param {object} datos
   * @param {boolean} [datos.completada]
   * @param {string|null} [datos.fechaCompletada]   "YYYY-MM-DD"
   * @param {string} [datos.prioridad]              'baja' | 'media' | 'alta'
   * @param {string} [datos.fechaCreacion]          "YYYY-MM-DD"
   * (el resto de datos los recibe Actividad)
   */
  constructor({
    id, nombre, descripcion = '', etiquetas = [], modoTiempo, timerMinutos = 0, tiempoInvertido = 0,
    completada = false, fechaCompletada = null, prioridad = 'media', fechaCreacion
  } = {}) {
    super({ id, nombre, descripcion, etiquetas, modoTiempo, timerMinutos, tiempoInvertido });

    this.completada = !!completada;
    this.fechaCompletada = this.completada ? (fechaCompletada || null) : null;
    this.prioridad = PRIORIDADES.includes(prioridad) ? prioridad : 'media';
    this.fechaCreacion = /^\d{4}-\d{2}-\d{2}$/.test(fechaCreacion || '') ? fechaCreacion : hoyStr();
  }

  /** ¿Es de prioridad alta? */
  get esAlta() {
    return this.prioridad === 'alta';
  }

  /** Recompensa: +10 XP / +10 Sucres; si es prioridad alta, +20 / +20. */
  calcularRecompensa() {
    return { ...(this.esAlta ? RECOMPENSA_ALTA : RECOMPENSA_NORMAL) };
  }

  /**
   * Marca la tarea como completada (hoy).
   * @returns {{ok:boolean, recompensa?:{xp:number,sucres:number}, motivo?:string}}
   */
  completar() {
    if (this.completada) return { ok: false, motivo: 'Esta tarea ya estaba completada.' };
    this.completada = true;
    this.fechaCompletada = hoyStr();
    return { ok: true, recompensa: this.calcularRecompensa() };
  }

  /**
   * Reabre la tarea SOLO si se completó hoy (por error). Así no se puede completar y
   * reabrir tareas de días anteriores para farmear recompensas.
   * @returns {{ok:boolean, recompensa?:{xp:number,sucres:number}, motivo?:string}}
   */
  reabrir() {
    if (!this.completada) return { ok: false, motivo: 'La tarea no estaba completada.' };
    if (this.fechaCompletada !== hoyStr()) {
      return { ok: false, motivo: 'Solo puedes reabrir tareas completadas hoy.' };
    }
    const recompensa = this.calcularRecompensa();
    this.completada = false;
    this.fechaCompletada = null;
    return { ok: true, recompensa };
  }
}
