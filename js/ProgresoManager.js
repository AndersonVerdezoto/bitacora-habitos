// js/ProgresoManager.js
// Economía v2.2: Chispas, Hoguera, Escudos de Hielo y registro diario. No toca el DOM ni el storage.

import { hoyStr, formatearFecha } from './Actividad.js';

export const MINIMO_DIARIO = 10;        // puntos para que el día cuente
export const PUNTOS_POR_CICLO = 100;    // cada ciclo de la Hoguera = 1 escudo
export const MAX_ESCUDOS = 2;
export const SEGUNDOS_POR_PUNTO = 300;  // enfoque: 1 punto cada 5 minutos

const entero = (n) => Math.max(0, Math.round(Number(n) || 0));

/** Suma (o resta) días a un "YYYY-MM-DD". */
function moverDia(fecha, delta) {
  const d = new Date(fecha + 'T12:00:00');
  d.setDate(d.getDate() + delta);
  return formatearFecha(d);
}

export class ProgresoManager {
  constructor({ chispas = 0, base = 0, escudos = 0, ciclosPremiados = 0,
    dias = {}, ultimoDiaEvaluado = null, legado = null } = {}) {
    this.chispas = entero(chispas);             // total acumulado
    this.base = entero(base);                   // lo que ya tenías al migrar (no llena la Hoguera)
    this.escudos = Math.min(MAX_ESCUDOS, entero(escudos));
    this.ciclosPremiados = entero(ciclosPremiados);
    this.dias = dias || {};                     // { fecha: { items:{id:pts}, enfoque, congelado, previo } }
    this.ultimoDiaEvaluado = ultimoDiaEvaluado;
    this.legado = legado;                       // datos v2.1 intactos (xp, sucres, canjes...)
  }

  /** Convierte el progreso v2.1 + tu historial al formato v2.2. */
  static migrar(viejo = {}, habitos = [], tareas = [], hoy = hoyStr()) {
    const xp = entero(viejo.xp);
    const p = new ProgresoManager({
      chispas: xp, base: xp,
      ultimoDiaEvaluado: moverDia(hoy, -1),    // no se juzgan días anteriores a la migración
      legado: JSON.parse(JSON.stringify(viejo))
    });
    const anotar = (fecha, id, puntos) => {
      const d = p._dia(fecha);
      if (fecha === hoy) d.items[id] = puntos;  // permite desmarcar lo de hoy (sin sumar dos veces)
      else d.previo = true;                    // día activo heredado
    };
    habitos.forEach(h => Object.keys(h.completions)
      .filter(f => h.completions[f])
      .forEach(f => anotar(f, h.id, h.calcularRecompensa().puntos)));
    tareas.filter(t => t.completada && t.fechaCompletada)
      .forEach(t => anotar(t.fechaCompletada, t.id, t.calcularRecompensa().puntos));
    return p;
  }

  // ---------- Consultas ----------

  _dia(fecha) {
    return this.dias[fecha] || (this.dias[fecha] = { items: {}, enfoque: 0 });
  }

  puntosDia(fecha = hoyStr()) {
    const d = this.dias[fecha];
    if (!d) return 0;
    const items = Object.values(d.items).reduce((s, n) => s + n, 0);
    return items + Math.floor(d.enfoque / SEGUNDOS_POR_PUNTO);
  }

  esActivo(fecha) {
    return !!this.dias[fecha]?.previo || this.puntosDia(fecha) >= MINIMO_DIARIO;
  }

  estaCongelado(fecha) {
    return !!this.dias[fecha]?.congelado;
  }

  /** Racha global: los días congelados la mantienen, pero no suman. */
  racha(hasta = hoyStr()) {
    let fecha = this.esActivo(hasta) ? hasta : moverDia(hasta, -1);
    let total = 0;
    while (this.esActivo(fecha) || this.estaCongelado(fecha)) {
      if (this.esActivo(fecha)) total++;
      fecha = moverDia(fecha, -1);
    }
    return total;
  }

  mejorRacha() {
    let mejor = 0, tramo = 0, previa = null;
    for (const f of Object.keys(this.dias).sort()) {
      if (!this.esActivo(f) && !this.estaCongelado(f)) continue;
      if (previa !== moverDia(f, -1)) tramo = 0;
      if (this.esActivo(f)) tramo++;
      mejor = Math.max(mejor, tramo);
      previa = f;
    }
    return mejor;
  }

  /** Estado de la Hoguera para la Bóveda. */
  hoguera() {
    const enCiclo = Math.max(0, this.chispas - this.base) % PUNTOS_POR_CICLO;
    return { puntos: enCiclo, meta: PUNTOS_POR_CICLO, porcentaje: Math.round(enCiclo / PUNTOS_POR_CICLO * 100) };
  }

  // ---------- Puntos ----------

  /** Anota los puntos de un hábito o tarea. No paga dos veces el mismo día. */
  otorgar(id, puntos, fecha = hoyStr()) {
    this.revisarDias(fecha);                   // primero se cierran los días pendientes
    const d = this._dia(fecha);
    if (id in d.items) return { puntos: 0, escudosGanados: 0 };
    d.items[id] = entero(puntos);
    return this._sumar(d.items[id]);
  }

  /** Resta exactamente lo que se dio ese día (aunque luego cambies el valor del hábito). */
  revertir(id, fecha = hoyStr()) {
    const items = this.dias[fecha]?.items;
    if (!items || !(id in items)) return 0;
    const puntos = items[id];
    delete items[id];
    this.chispas = Math.max(0, this.chispas - puntos);
    return puntos;
  }

  /** Acumula segundos de enfoque; los puntos salen del total del día. */
  registrarEnfoque(segundos, fecha = hoyStr()) {
    this.revisarDias(fecha);
    const d = this._dia(fecha);
    const antes = Math.floor(d.enfoque / SEGUNDOS_POR_PUNTO);
    d.enfoque += entero(segundos);
    return this._sumar(Math.floor(d.enfoque / SEGUNDOS_POR_PUNTO) - antes);
  }

  _sumar(puntos) {
    this.chispas += puntos;
    const ciclos = Math.floor(Math.max(0, this.chispas - this.base) / PUNTOS_POR_CICLO);
    let ganados = 0;
    while (this.ciclosPremiados < ciclos) {    // cada ciclo se premia una sola vez
      this.ciclosPremiados++;
      if (this.escudos < MAX_ESCUDOS) { this.escudos++; ganados++; }
    }
    return { puntos, escudosGanados: ganados };
  }

  // ---------- Cierre de días ----------

  /**
   * Revisa los días terminados. Solo gasta escudos si alcanzan para todo el hueco.
   * @returns {string[]} fechas congeladas en esta revisión
   */
  revisarDias(hoy = hoyStr()) {
    const ayer = moverDia(hoy, -1);
    if (!this.ultimoDiaEvaluado) this.ultimoDiaEvaluado = ayer;
    if (ayer <= this.ultimoDiaEvaluado) return [];   // nada nuevo (o el reloj retrocedió)

    let viva = this.racha(this.ultimoDiaEvaluado) > 0;
    const congelados = [];
    let hueco = [];
    const cerrarHueco = () => {
      if (!hueco.length) return;
      if (viva && hueco.length <= this.escudos) {
        hueco.forEach(f => { this._dia(f).congelado = true; });
        this.escudos -= hueco.length;
        congelados.push(...hueco);
      } else viva = false;
      hueco = [];
    };
    for (let f = moverDia(this.ultimoDiaEvaluado, 1); f <= ayer; f = moverDia(f, 1)) {
      if (this.esActivo(f)) { cerrarHueco(); viva = true; }
      else hueco.push(f);
    }
    cerrarHueco();
    this.ultimoDiaEvaluado = ayer;
    return congelados;
  }

  // ---------- Persistencia ----------

  aJSON() {
    const { chispas, base, escudos, ciclosPremiados, dias, ultimoDiaEvaluado, legado } = this;
    return { version: '2.2', chispas, base, escudos, ciclosPremiados, dias, ultimoDiaEvaluado, legado };
  }
}
