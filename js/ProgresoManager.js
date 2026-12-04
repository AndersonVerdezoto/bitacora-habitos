// js/ProgresoManager.js
// Economía del juego: XP, niveles, Sucres (moneda), Bóveda de recompensas y canjes.
// No toca el DOM ni el almacenamiento: StorageManager lo guarda y lo reconstruye.

/** XP que cuesta pasar de un nivel al siguiente = nivel * 120 (nivel 1 -> 2: 120, nivel 2 -> 3: 240...). */
export const XP_POR_NIVEL = 120;

/** Convierte cualquier valor a entero >= 0. */
const entero = (n) => Math.max(0, Math.round(Number(n) || 0));

export class ProgresoManager {
  /**
   * @param {object} [datos]
   * @param {number} [datos.xp]                XP total acumulado (nunca baja al gastar Sucres)
   * @param {number} [datos.sucres]            Saldo actual de Sucres
   * @param {object[]} [datos.recompensas]     [{ id, nombre, costoSucres }]
   * @param {object[]} [datos.historialCanjes] [{ id, recompensaId, nombre, costoSucres, fecha }]
   */
  constructor({ xp = 0, sucres = 0, recompensas = [], historialCanjes = [] } = {}) {
    this.xp = entero(xp);
    this.sucres = entero(sucres);

    this.recompensas = (Array.isArray(recompensas) ? recompensas : [])
      .filter(r => r && typeof r === 'object' && r.id && typeof r.nombre === 'string' && r.nombre.trim())
      .map(r => ({ id: String(r.id), nombre: r.nombre.trim(), costoSucres: entero(r.costoSucres) }));

    this.historialCanjes = (Array.isArray(historialCanjes) ? historialCanjes : [])
      .filter(c => c && typeof c === 'object' && c.nombre)
      .map(c => ({
        id: String(c.id || ProgresoManager.generarId('c')),
        recompensaId: c.recompensaId ? String(c.recompensaId) : null,
        nombre: String(c.nombre),
        costoSucres: entero(c.costoSucres),
        fecha: String(c.fecha || '')
      }));
  }

  static generarId(prefijo = 'r') {
    return `${prefijo}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  // ---------- Niveles ----------

  /**
   * Nivel actual y avance hacia el siguiente a partir del XP total.
   * @returns {{nivel:number, xpEnNivel:number, xpParaSiguiente:number, faltan:number, porcentaje:number}}
   */
  calcularNivel(xpTotal = this.xp) {
    let nivel = 1;
    let restante = entero(xpTotal);
    while (restante >= nivel * XP_POR_NIVEL) {
      restante -= nivel * XP_POR_NIVEL;
      nivel++;
    }
    const xpParaSiguiente = nivel * XP_POR_NIVEL;
    return {
      nivel,
      xpEnNivel: restante,
      xpParaSiguiente,
      faltan: xpParaSiguiente - restante,
      porcentaje: Math.round((restante / xpParaSiguiente) * 100)
    };
  }

  /** Atajo: número del nivel actual. */
  get nivel() {
    return this.calcularNivel().nivel;
  }

  // ---------- Ganancias ----------

  /**
   * Suma XP y Sucres (al completar un hábito o una tarea).
   * @returns {{xp:number, sucres:number, nivelAntes:number, nivelDespues:number, subioNivel:boolean}}
   */
  registrarGanancia(xp, sucres) {
    const ganaXp = entero(xp);
    const ganaSucres = entero(sucres);
    const nivelAntes = this.nivel;
    this.xp += ganaXp;
    this.sucres += ganaSucres;
    const nivelDespues = this.nivel;
    return { xp: ganaXp, sucres: ganaSucres, nivelAntes, nivelDespues, subioNivel: nivelDespues > nivelAntes };
  }

  /**
   * Resta XP y Sucres (al desmarcar hoy por error), para no farmear marcando y desmarcando.
   * Nunca deja los valores por debajo de 0.
   * @returns {{xp:number, sucres:number, nivelAntes:number, nivelDespues:number, bajoNivel:boolean}}
   */
  revertirGanancia(xp, sucres) {
    const quitaXp = entero(xp);
    const quitaSucres = entero(sucres);
    const nivelAntes = this.nivel;
    this.xp = Math.max(0, this.xp - quitaXp);
    this.sucres = Math.max(0, this.sucres - quitaSucres);
    const nivelDespues = this.nivel;
    return { xp: quitaXp, sucres: quitaSucres, nivelAntes, nivelDespues, bajoNivel: nivelDespues < nivelAntes };
  }

  // ---------- Bóveda de recompensas ----------

  /**
   * Crea una recompensa en la Bóveda.
   * @returns {{ok:boolean, recompensa?:object, motivo?:string}}
   */
  agregarRecompensa(nombre, costoSucres) {
    const limpio = String(nombre || '').trim();
    const costo = entero(costoSucres);
    if (!limpio) return { ok: false, motivo: 'Escribe un nombre para la recompensa.' };
    if (costo < 1) return { ok: false, motivo: 'El costo debe ser de al menos 1 Sucre.' };
    const recompensa = { id: ProgresoManager.generarId('r'), nombre: limpio, costoSucres: costo };
    this.recompensas.push(recompensa);
    return { ok: true, recompensa };
  }

  /** Elimina una recompensa de la Bóveda (el historial de canjes se conserva). */
  eliminarRecompensa(id) {
    const antes = this.recompensas.length;
    this.recompensas = this.recompensas.filter(r => r.id !== id);
    return this.recompensas.length < antes;
  }

  /**
   * Canjea una recompensa: descuenta Sucres (el XP no cambia) y la anota en el historial.
   * @returns {{ok:boolean, canje?:object, motivo?:string}}
   */
  canjearRecompensa(id) {
    const recompensa = this.recompensas.find(r => r.id === id);
    if (!recompensa) return { ok: false, motivo: 'Esa recompensa ya no existe.' };
    if (this.sucres < recompensa.costoSucres) {
      return { ok: false, motivo: `Te faltan ${recompensa.costoSucres - this.sucres} Sucres.` };
    }
    this.sucres -= recompensa.costoSucres;
    const canje = {
      id: ProgresoManager.generarId('c'),
      recompensaId: recompensa.id,
      nombre: recompensa.nombre,
      costoSucres: recompensa.costoSucres,
      fecha: new Date().toISOString()
    };
    this.historialCanjes.push(canje);
    return { ok: true, canje };
  }

  // ---------- Persistencia ----------

  /** Objeto plano listo para JSON. */
  aJSON() {
    return {
      xp: this.xp,
      sucres: this.sucres,
      recompensas: this.recompensas.map(r => ({ ...r })),
      historialCanjes: this.historialCanjes.map(c => ({ ...c }))
    };
  }
}
