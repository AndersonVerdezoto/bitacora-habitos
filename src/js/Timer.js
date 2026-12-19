// js/Timer.js
// Reloj reutilizable con dos modos. No toca el DOM ni los datos:
// avisa a quien lo use mediante callbacks.
//   - Cuenta regresiva (por defecto): baja desde "minutos" hasta 00:00 y llama a onFin.
//   - Cronómetro libre (ascendente: true): sube desde 00:00 sin límite; nunca llama a onFin.

export class Timer {
  /**
   * @param {number} minutos               Duración de la cuenta regresiva (se ignora si es ascendente)
   * @param {object} [opciones]
   * @param {Function} [opciones.onTick]   Se llama al iniciar, pausar, reiniciar y cada ~250 ms
   * @param {Function} [opciones.onFin]    Se llama una sola vez al llegar a 00:00 (solo cuenta regresiva)
   * @param {boolean} [opciones.ascendente] true = cronómetro libre
   */
  constructor(minutos, { onTick, onFin, ascendente = false } = {}) {
    this.ascendente = ascendente;
    this.duracionMs = ascendente ? 0 : minutos * 60000;
    this.restanteMs = this.duracionMs;   // cuenta regresiva: lo que falta
    this.acumuladoMs = 0;                // cronómetro: tiempo de tramos anteriores ya pausados
    this.onTick = onTick || (() => { });
    this.onFin = onFin || (() => { });
    this._finEn = null;                  // cuenta regresiva: momento exacto en que debería terminar
    this._inicioEn = null;               // cronómetro: momento en que arrancó el tramo actual
    this._intervalo = null;
  }

  get corriendo() { return this._intervalo !== null; }

  /** Milisegundos transcurridos (en cualquier modo), incluso con el reloj en marcha. */
  get transcurridoMs() {
    if (this.ascendente) {
      return this.acumuladoMs + (this.corriendo ? Date.now() - this._inicioEn : 0);
    }
    const restante = this.corriendo ? Math.max(0, this._finEn - Date.now()) : this.restanteMs;
    return this.duracionMs - restante;
  }

  /** ¿Hay progreso pausado que se pueda continuar? */
  get conProgreso() {
    if (this.ascendente) return this.acumuladoMs > 0;
    return this.restanteMs > 0 && this.restanteMs < this.duracionMs;
  }

  /** Inicia o reanuda. Si la cuenta regresiva ya había terminado, arranca de nuevo desde el inicio. */
  iniciar() {
    if (this.corriendo) return;
    if (this.ascendente) {
      this._inicioEn = Date.now();
    } else {
      if (this.restanteMs <= 0) this.restanteMs = this.duracionMs;
      // Usamos la hora real (no contamos ticks) para que no se atrase si la ventana queda en segundo plano
      this._finEn = Date.now() + this.restanteMs;
    }
    this._intervalo = setInterval(() => this._tick(), 250);
    this.onTick();
  }

  pausar() {
    if (!this.corriendo) return;
    if (this.ascendente) {
      this.acumuladoMs += Date.now() - this._inicioEn;
      this._inicioEn = null;
    } else {
      this.restanteMs = Math.max(0, this._finEn - Date.now());
    }
    this._detener();
    this.onTick();
  }

  reiniciar() {
    this._detener();
    this._inicioEn = null;
    this._finEn = null;
    this.acumuladoMs = 0;
    this.restanteMs = this.duracionMs;
    this.onTick();
  }

  /** Tiempo como "MM:SS" (o "H:MM:SS" en el cronómetro si pasa de una hora). */
  formato() {
    const seg = this.ascendente
      ? Math.floor(this.transcurridoMs / 1000)
      : Math.ceil(this.restanteMs / 1000);
    const h = Math.floor(seg / 3600);
    const m = Math.floor((seg % 3600) / 60);
    const s = seg % 60;
    const dos = (n) => String(n).padStart(2, '0');
    if (this.ascendente && h > 0) return `${h}:${dos(m)}:${dos(s)}`;
    return `${dos(Math.floor(seg / 60))}:${dos(s)}`;
  }

  _tick() {
    if (this.ascendente) {
      this.onTick();
      return;
    }
    this.restanteMs = Math.max(0, this._finEn - Date.now());
    if (this.restanteMs <= 0) {
      this._detener();
      this.onTick();
      this.onFin();
    } else {
      this.onTick();
    }
  }

  _detener() {
    clearInterval(this._intervalo);
    this._intervalo = null;
  }
}