// js/Actividad.js
// Clase PADRE de todo lo que se puede completar y da recompensa (Habito, Tarea).
// No toca el DOM ni el almacenamiento. Define lo que TODA actividad tiene en común
// y los métodos "polimórficos" que cada hija sobrescribe a su manera:
//   - calcularRecompensa() -> { xp, sucres }
//   - completar()          -> { ok, recompensa | motivo }

/** Modos de seguimiento de tiempo disponibles. */
export const MODOS_TIEMPO = ['check', 'cuenta', 'cronometro'];

/** Minutos por defecto de la cuenta regresiva. */
export const MINUTOS_POR_DEFECTO = 25;

/** Convierte un Date a texto "YYYY-MM-DD" (hora local). */
export function formatearFecha(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dia}`;
}

/** Fecha de hoy como "YYYY-MM-DD". */
export function hoyStr() {
  return formatearFecha(new Date());
}

export class Actividad {
  /** Prefijo del id. Cada hija lo cambia (h_ para hábitos, t_ para tareas). */
  static PREFIJO_ID = 'a';

  /**
   * @param {object} datos
   * @param {string} [datos.id]
   * @param {string} datos.nombre
   * @param {string} [datos.descripcion]
   * @param {string[]} [datos.etiquetas]
   * @param {string} [datos.modoTiempo]       'check' | 'cuenta' | 'cronometro'
   * @param {number} [datos.timerMinutos]     Minutos de la cuenta regresiva (solo modo "cuenta")
   * @param {number} [datos.tiempoInvertido]  Segundos invertidos en total
   */
  constructor({
    id, nombre, descripcion = '', etiquetas = [],
    modoTiempo, timerMinutos = 0, tiempoInvertido = 0
  } = {}) {
    // Clase abstracta: solo se puede crear a través de Habito o Tarea.
    if (new.target === Actividad) {
      throw new TypeError('Actividad es una clase base: usa Habito o Tarea.');
    }

    this.id = id || new.target.generarId();
    this.nombre = nombre;
    this.descripcion = String(descripcion || '').trim();
    this.etiquetas = Array.isArray(etiquetas)
      ? etiquetas.filter(e => typeof e === 'string' && e.trim()).map(e => e.trim())
      : [];

    // Compatibilidad: si no hay "modoTiempo" válido, se deduce de timerMinutos.
    this.timerMinutos = Math.max(0, Number(timerMinutos) || 0);
    this.modoTiempo = MODOS_TIEMPO.includes(modoTiempo)
      ? modoTiempo
      : (this.timerMinutos > 0 ? 'cuenta' : 'check');
    if (this.modoTiempo === 'cuenta' && this.timerMinutos < 1) this.timerMinutos = MINUTOS_POR_DEFECTO;
    if (this.modoTiempo !== 'cuenta') this.timerMinutos = 0;

    this.tiempoInvertido = Math.max(0, Math.round(Number(tiempoInvertido) || 0));
  }

  /** Genera un id único usando el prefijo de la clase que lo llama. */
  static generarId() {
    return `${this.PREFIJO_ID}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  // ---------- Métodos polimórficos (las hijas los sobrescriben) ----------

  /** Recompensa que da completar esta actividad. La base no da nada. */
  calcularRecompensa() {
    return { xp: 0, sucres: 0 };
  }

  /** Completa la actividad. Cada hija define su propia regla. */
  completar() {
    throw new Error(`${this.constructor.name} debe implementar completar()`);
  }

  // ---------- Tiempo ----------

  /** Suma segundos al tiempo invertido total. Devuelve los segundos sumados. */
  sumarTiempo(segundos) {
    const s = Math.max(0, Math.round(Number(segundos) || 0));
    this.tiempoInvertido += s;
    return s;
  }

  /** Convierte segundos a un texto corto: "40 s", "25 min" o "1 h 05 min". */
  static formatearDuracion(segundos) {
    const s = Math.max(0, Math.round(Number(segundos) || 0));
    if (s === 0) return '0 min';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return `${h} h ${String(m).padStart(2, '0')} min`;
    if (m > 0) return `${m} min`;
    return `${s} s`;
  }
}
