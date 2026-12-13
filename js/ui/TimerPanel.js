// js/ui/TimerPanel.js
// Reloj de enfoque compartido por la Bitácora (hábitos) y la vista Tareas (tarea enfocada):
// crea y conserva los Timer, dibuja su panel, enlaza sus botones, actualiza los números en cada tick
// y, al terminar, completa la actividad y suma la recompensa. Incluye el aviso sonoro (Web Audio).
// Los relojes siguen corriendo aunque cambies de vista.

import { Habito, hoyStr } from '../Habito.js';
import { Tarea } from '../Tarea.js';
import { Timer } from '../Timer.js';
import { textoGanancia } from './Utils.js';

export class TimerPanel {
  /**
   * @param {object}   deps
   * @param {Function} deps.icono                       icono(nombre, tam) -> SVG (js/ui/Icons.js)
   * @param {Function} deps.getEstado                   () => estado vivo (se reemplaza al importar un respaldo)
   * @param {Function} deps.getProgreso                 () => ProgresoManager vivo
   * @param {Function} deps.esPrivado                   () => true si está activo el modo privado (sin relojes)
   * @param {Function} deps.guardar                     () => guarda el estado
   * @param {Function} deps.renderTodo                  () => repinta toda la app
   * @param {Function} deps.toast                       (texto) => aviso flotante
   * @param {Function} deps.getActividadEnPantalla      () => hábito o tarea cuyo reloj está visible ahora (o null)
   */
  constructor({ icono, getEstado, getProgreso, esPrivado, guardar, renderTodo, toast, getActividadEnPantalla }) {
    this.icono = icono;
    this._getEstado = getEstado;
    this._getProgreso = getProgreso;
    this._esPrivado = esPrivado;
    this.guardar = guardar;
    this.renderTodo = renderTodo;
    this.toast = toast;
    this.getActividadEnPantalla = getActividadEnPantalla;

    this.timers = new Map();   // id (hábito o tarea) -> Timer
    this.audioCtx = null;      // contexto de Web Audio (se crea al pulsar Iniciar)
  }

  get estado() { return this._getEstado(); }
  get progreso() { return this._getProgreso(); }
  get esPrivado() { return this._esPrivado(); }
  $(id) { return document.getElementById(id); }

  // =====================================================================
  // Para las vistas y UI.js
  // =====================================================================

  /** Detiene un reloj, lo olvida y devuelve los segundos que alcanzó a correr (0 si no había reloj). */
  detenerYDescartar(id) {
    const timer = this.timers.get(id);
    if (!timer) return 0;
    timer.pausar();
    const segundos = Math.floor(timer.transcurridoMs / 1000);
    this.descartar(id);
    return segundos;
  }

  /** Detiene y olvida todos los relojes (al restaurar un respaldo). */
  descartarTodos() {
    [...this.timers.keys()].forEach(id => this.descartar(id));
  }

  // =====================================================================
  // Relojes: cuenta regresiva y cronómetro libre (hábitos y tareas)
  // =====================================================================
  /** Obtiene (o crea) el Timer de un hábito o tarea según su modo de tiempo. */
  _obtenerTimer(actividad) {
    let t = this.timers.get(actividad.id);
    if (!t) {
      t = new Timer(actividad.timerMinutos, {
        ascendente: actividad.modoTiempo === 'cronometro',
        onTick: () => this._pintarTimer(actividad.id),
        onFin: () => this._finTimer(actividad.id)
      });
      this.timers.set(actividad.id, t);
    }
    return t;
  }

  /** Detiene y olvida el Timer (al eliminar, cambiar el modo, completar o restaurar un respaldo). */
  descartar(id) {
    const t = this.timers.get(id);
    if (t) { t.pausar(); this.timers.delete(id); }
  }

  /** HTML de la etiqueta del panel según el modo y el estado del reloj. */
  _etiquetaTimer(actividad, t) {
    if (actividad.modoTiempo === 'cronometro') {
      return `${this.icono('stopwatch', 15)}<span>Cronómetro libre · tiempo invertido</span>`;
    }
    if (t.restanteMs === 0) {
      const que = actividad instanceof Tarea ? 'tarea completada' : 'hoy quedó marcado';
      return `${this.icono('check', 15)}<span>Sesión completada · ${que}</span>`;
    }
    return `${this.icono('hourglass', 15)}<span>Enfoque · ${actividad.timerMinutos} min</span>`;
  }

  /** Texto del botón principal según el estado del reloj. */
  _textoBotonTimer(t) {
    if (t.corriendo) return 'Pausar';
    if (t.conProgreso) return 'Continuar';
    return 'Iniciar';
  }

  /** Línea pequeña con el tiempo acumulado. */
  _resumenTiempo(actividad) {
    const esHabito = actividad instanceof Habito;
    const total = esHabito ? actividad.tiempoTotal() : actividad.tiempoInvertido;
    if (total <= 0) return 'Sin tiempo registrado aún';
    if (!esHabito) return `Total ${Habito.formatearDuracion(total)}`;
    const hoy = actividad.obtenerTiempo(hoyStr());
    return `Hoy ${Habito.formatearDuracion(hoy)} · Total ${Habito.formatearDuracion(total)}`;
  }

  /** HTML del panel del reloj. No existe en modo privado ni en actividades de "check simple". */
  html(actividad) {
    if (this.esPrivado || actividad.modoTiempo === 'check') return '';
    const t = this._obtenerTimer(actividad);
    const esCrono = actividad.modoTiempo === 'cronometro';
    return `
      <div class="timer-panel${t.corriendo ? ' running' : ''}" id="timerPanel">
        <div>
          <div class="timer-label" id="timerLabel">${this._etiquetaTimer(actividad, t)}</div>
          <div class="timer-display" id="timerDisplay">${t.formato()}</div>
          <div class="timer-resumen mono" id="timerResumen">${this._resumenTiempo(actividad)}</div>
        </div>
        <div class="timer-actions">
          <button type="button" class="timer-btn primary" id="timerStart">${this._textoBotonTimer(t)}</button>
          ${esCrono ? `<button type="button" class="timer-btn" id="timerSave" ${t.transcurridoMs < 1000 ? 'disabled' : ''}>Guardar tiempo</button>` : ''}
          <button type="button" class="timer-btn" id="timerReset">Reiniciar</button>
        </div>
      </div>`;
  }

  /** Conecta los botones del panel del reloj (se llama tras pintar el panel). */
  enlazar(actividad) {
    if (!this.$('timerPanel')) return;   // esta actividad no tiene reloj
    const t = this._obtenerTimer(actividad);
    this.$('timerStart').addEventListener('click', () => {
      this._prepararAudio();   // el navegador solo permite sonido tras un clic: lo desbloqueamos aquí
      if (t.corriendo) t.pausar(); else t.iniciar();
    });
    this.$('timerReset').addEventListener('click', () => t.reiniciar());
    const guardar = this.$('timerSave');
    if (guardar) guardar.addEventListener('click', () => this.guardarCronometro(actividad));
  }

  /** Actualiza solo los números y botones (sin redibujar todo el panel). */
  _pintarTimer(id) {
    const a = this.getActividadEnPantalla();
    if (!a || a.id !== id || !this.$('timerPanel')) return;   // ese reloj no está en pantalla: nada que pintar
    const t = this.timers.get(id);
    if (!t) return;

    this.$('timerDisplay').textContent = t.formato();
    const etiqueta = this._etiquetaTimer(a, t);
    const elEtiqueta = this.$('timerLabel');
    if (elEtiqueta.dataset.html !== etiqueta) {     // solo se redibuja si cambió, para no repintar el SVG en cada tick
      elEtiqueta.innerHTML = etiqueta;
      elEtiqueta.dataset.html = etiqueta;
    }
    this.$('timerStart').textContent = this._textoBotonTimer(t);
    this.$('timerPanel').classList.toggle('running', t.corriendo);
    const guardar = this.$('timerSave');
    if (guardar) guardar.disabled = t.transcurridoMs < 1000;
  }

  /** Suma el tiempo de una sesión al hábito (por día) o a la tarea (total). */
  _registrarSesion(actividad, segundos) {
    if (actividad instanceof Habito) actividad.registrarTiempo(hoyStr(), segundos);
    else actividad.sumarTiempo(segundos);
    this.progreso.registrarEnfoque(segundos);
  }

  /**
   * Callback de la cuenta regresiva al llegar a 00:00: avisa con sonido, registra el tiempo,
   * completa el hábito (hoy) o la tarea y suma la ganancia en ProgresoManager.
   * Si hoy ya estaba completado, solo se registra el tiempo (no se paga dos veces).
   */
  _finTimer(id) {
    const actividad = this.estado.habitos.find(x => x.id === id) || this.estado.adicciones.find(x => x.id === id) || this.estado.tareas.find(x => x.id === id);
    if (!actividad) return;
    this._sonarAviso();
    this._registrarSesion(actividad, actividad.timerMinutos * 60);

    const r = actividad.completar();
    if (r.ok) {
      const g = this.progreso.otorgar(actividad.id, r.recompensa.puntos);
      this.toast(textoGanancia(g));
    }
    if (actividad instanceof Tarea) this.timers.delete(id);   // la tarea ya está hecha: el reloj no se reutiliza
    this.guardar();
    this.renderTodo();   // actualiza racha, rango, anillo del día, mapa de calor, contadores y saldo
  }

  /** Cronómetro libre: guarda el tiempo transcurrido, marca hoy (con recompensa) y reinicia el reloj. */
  guardarCronometro(habito) {
    const t = this.timers.get(habito.id);
    if (!t) return;
    t.pausar();
    const segundos = Math.floor(t.transcurridoMs / 1000);
    if (segundos < 1) return;
    this._registrarSesion(habito, segundos);

    const r = habito.completar();
    if (r.ok) {
      const g = this.progreso.otorgar(habito.id, r.recompensa.puntos);
      this.toast(textoGanancia(g));
    }
    t.reiniciar();
    this.guardar();
    this.renderTodo();
  }

  // ---------- Aviso sonoro (Web Audio API, sin archivos externos) ----------

  /** Crea (una sola vez) y despierta el contexto de audio. Devuelve null si el navegador no lo soporta. */
  _prepararAudio() {
    try {
      if (!this.audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.audioCtx = new AC();
      }
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
      return this.audioCtx;
    } catch (e) {
      return null;
    }
  }

  /** Acorde suave de 3 notas ascendentes (Mi, Sol, Do agudo). */
  _sonarAviso() {
    const ctx = this._prepararAudio();
    if (!ctx) return;
    const notas = [659.25, 783.99, 1046.5];   // frecuencias en Hz
    notas.forEach((frecuencia, i) => {
      const inicio = ctx.currentTime + i * 0.28;
      const osc = ctx.createOscillator();
      const ganancia = ctx.createGain();
      osc.type = 'sine';                       // onda suave, nada estridente
      osc.frequency.value = frecuencia;
      // Volumen: sube rápido y se apaga despacio para que suene como campanita
      ganancia.gain.setValueAtTime(0.0001, inicio);
      ganancia.gain.exponentialRampToValueAtTime(0.18, inicio + 0.03);
      ganancia.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.9);
      osc.connect(ganancia);
      ganancia.connect(ctx.destination);
      osc.start(inicio);
      osc.stop(inicio + 1);
    });
  }
}
