// js/ui/TareasView.js
// Vista "Tareas": pendientes (ordenadas por prioridad), completadas colapsables, completar/reabrir,
// editar, eliminar y lanzar el temporizador de enfoque.
// Pinta el DOM y reacciona a los clics; no guarda datos por su cuenta: usa lo que le inyecta UI.js.

import { Habito, hoyStr } from '../Habito.js';
import { escapeHtml, fechaCorta, textoGanancia, textoReversion } from './Utils.js';

const TEXTO_PRIORIDAD = { baja: 'Baja', media: 'Media', alta: 'Alta' };
const ORDEN_PRIORIDAD = { alta: 0, media: 1, baja: 2 };   // para ordenar las pendientes

export class TareasView {
  /**
   * @param {object}   deps
   * @param {Function} deps.icono         icono(nombre, tam) -> SVG (js/ui/Icons.js)
   * @param {object}   deps.modales       ModalManager (abre el editor de tarea y la confirmación de eliminar)
   * @param {object}   deps.timerPanel    TimerPanel (HTML y botones del reloj de la tarea enfocada)
   * @param {Function} deps.getEstado     () => estado vivo (se reemplaza al importar un respaldo)
   * @param {Function} deps.getProgreso   () => ProgresoManager vivo
   * @param {Function} deps.guardar       () => guarda el estado
   * @param {Function} deps.renderTodo    () => repinta toda la app
   * @param {Function} deps.toast         (texto) => aviso flotante
   */
  constructor({ icono, modales, timerPanel, getEstado, getProgreso, guardar, renderTodo, toast }) {
    this.icono = icono;
    this.modales = modales;
    this.timerPanel = timerPanel;
    this._getEstado = getEstado;
    this._getProgreso = getProgreso;
    this.guardar = guardar;
    this.renderTodo = renderTodo;
    this.toast = toast;

    this.tareaEnfoqueId = null;          // tarea cuyo temporizador se muestra arriba
    this.completadasAbiertas = false;    // sección "Completadas" colapsada por defecto
  }

  get estado() { return this._getEstado(); }
  get progreso() { return this._getProgreso(); }
  $(id) { return document.getElementById(id); }

  /** Tarea enfocada cuyo reloj se ve en pantalla (o null). La usa UI.js para saber qué reloj pintar. */
  actividadEnfocada() { return this._tareaEnfoque(); }

  /** UI.js lo llama al eliminar una tarea. */
  olvidar(id) { if (this.tareaEnfoqueId === id) this.tareaEnfoqueId = null; }

  /** UI.js lo llama al restaurar un respaldo. */
  reiniciar() { this.tareaEnfoqueId = null; }

  // =====================================================================
  // Pintado
  // =====================================================================
  /** Tarea cuyo temporizador se muestra arriba (solo si sigue pendiente y tiene cuenta regresiva). */
  _tareaEnfoque() {
    const t = this.estado.tareas.find(x => x.id === this.tareaEnfoqueId);
    return t && !t.completada && t.modoTiempo === 'cuenta' ? t : null;
  }

  render() {
    const cont = this.$('tasksView');
    const tareas = this.estado.tareas;

    // Pendientes: primero las de prioridad alta; a igualdad, las más antiguas primero
    const pendientes = tareas.filter(t => !t.completada).sort((a, b) =>
      ORDEN_PRIORIDAD[a.prioridad] - ORDEN_PRIORIDAD[b.prioridad] ||
      a.fechaCreacion.localeCompare(b.fechaCreacion));
    // Completadas: las más recientes primero
    const completadas = tareas.filter(t => t.completada).sort((a, b) =>
      (b.fechaCompletada || '').localeCompare(a.fechaCompletada || ''));

    const enfoque = this._tareaEnfoque();
    if (!enfoque) this.tareaEnfoqueId = null;

    const enfoqueHtml = enfoque ? `
      <div class="focus-card">
        <div class="focus-title">${this.icono('hourglass', 14)}<span>Enfocado en: <b>${escapeHtml(enfoque.nombre)}</b></span></div>
        ${this.timerPanel.html(enfoque)}
      </div>` : '';

    const pendientesHtml = pendientes.length
      ? `<div class="task-list">${pendientes.map(t => this._htmlFilaTarea(t)).join('')}</div>`
      : '<div class="task-empty">No tienes tareas pendientes. Pulsa "Nueva tarea" para añadir una.</div>';

    const completadasHtml = completadas.length ? `
      <button type="button" class="task-section-toggle" data-accion="ver-completadas" aria-expanded="${this.completadasAbiertas}">
        <span class="chev-open">${this.icono('chevronRight', 14)}</span>
        <span>Completadas</span><span class="count mono">${completadas.length}</span>
      </button>
      ${this.completadasAbiertas ? `<div class="task-list">${completadas.map(t => this._htmlFilaTarea(t)).join('')}</div>` : ''}` : '';

    cont.innerHTML = `
      <div class="habit-header">
        <div class="habit-title-block">
          <div class="title-group"><h2>Tareas</h2></div>
          <p class="habit-desc">Completar una tarea da +10 XP y +10 Sucres (+20 y +20 si es de prioridad alta).</p>
        </div>
      </div>
      ${enfoqueHtml}
      <div class="task-section-title">Pendientes <span class="count mono">${pendientes.length}</span></div>
      ${pendientesHtml}
      ${completadasHtml}
    `;

    if (enfoque) this.timerPanel.enlazar(enfoque);
  }

  /** HTML de una fila de tarea (pendiente o completada). */
  _htmlFilaTarea(t) {
    const hecha = t.completada;
    const puedeReabrir = hecha && t.fechaCompletada === hoyStr();
    const etiquetas = t.etiquetas.map(e => `<span class="tag-pill">#${escapeHtml(e)}</span>`).join('');
    const chips = [
      `<span class="meta-chip prio-${t.prioridad}">${this.icono('flag', 12)}${TEXTO_PRIORIDAD[t.prioridad]}</span>`,
      t.modoTiempo === 'cuenta' ? `<span class="meta-chip mono">${this.icono('hourglass', 12)}${t.timerMinutos} min</span>` : '',
      t.tiempoInvertido > 0 ? `<span class="meta-chip mono">${this.icono('clock', 12)}${Habito.formatearDuracion(t.tiempoInvertido)}</span>` : '',
      hecha && t.fechaCompletada ? `<span class="meta-chip">${this.icono('check', 12)}${fechaCorta(t.fechaCompletada)}</span>` : ''
    ].join('');

    let titulo = 'Completar tarea';
    if (hecha) titulo = puedeReabrir ? 'Reabrir tarea' : 'Solo puedes reabrir tareas completadas hoy';
    const nombre = escapeHtml(t.nombre);

    const herramientas = [
      !hecha && t.modoTiempo === 'cuenta'
        ? `<button type="button" class="row-btn" data-accion="enfocar" data-id="${t.id}" aria-label="Enfocar ${nombre}" title="Enfocar con temporizador">${this.icono('hourglass', 15)}</button>` : '',
      !hecha
        ? `<button type="button" class="row-btn" data-accion="editar-tarea" data-id="${t.id}" aria-label="Editar ${nombre}" title="Editar">${this.icono('pencil', 15)}</button>` : '',
      `<button type="button" class="row-btn danger" data-accion="eliminar-tarea" data-id="${t.id}" aria-label="Eliminar ${nombre}" title="Eliminar">${this.icono('trash', 15)}</button>`
    ].join('');

    return `
      <div class="task-row${hecha ? ' done' : ''}${t.id === this.tareaEnfoqueId && !hecha ? ' focused' : ''}">
        <button type="button" class="task-check prio-${t.prioridad}${hecha ? ' checked' : ''}${hecha && !puedeReabrir ? ' locked' : ''}"
          data-accion="toggle-tarea" data-id="${t.id}" aria-label="${hecha ? 'Reabrir' : 'Completar'} tarea: ${nombre}" title="${titulo}">${hecha ? this.icono('check', 13) : ''}</button>
        <div class="task-body">
          <div class="task-name">${nombre}</div>
          ${t.descripcion ? `<div class="task-desc">${escapeHtml(t.descripcion)}</div>` : ''}
          <div class="task-meta">${chips}${etiquetas}</div>
        </div>
        <div class="task-tools">${herramientas}</div>
      </div>`;
  }

  // =====================================================================
  // Acciones
  // =====================================================================
  /** Completa o reabre una tarea y conecta la recompensa con ProgresoManager. */
  _alternarTarea(id) {
    const t = this.estado.tareas.find(x => x.id === id);
    if (!t) return;

    if (t.completada) {
      const r = t.reabrir();
      if (!r.ok) { this.toast(r.motivo); return; }
      const g = this.progreso.revertirGanancia(r.recompensa.xp, r.recompensa.sucres);
      this.toast(textoReversion(g, 'Tarea reabierta'));
    } else {
      // Si tenía un temporizador en marcha, se detiene y se guarda el tiempo que alcanzó a enfocarse
      const s = this.timerPanel.detenerYDescartar(t.id);   // segundos enfocados (0 si no había reloj)
      if (s >= 1) t.sumarTiempo(s);
      const r = t.completar();
      if (!r.ok) { this.toast(r.motivo); return; }
      const g = this.progreso.registrarGanancia(r.recompensa.xp, r.recompensa.sucres);
      this.toast(textoGanancia(g));
    }
    this.guardar();
    this.renderTodo();
  }

  // =====================================================================
  // Eventos (se enlazan una sola vez)
  // =====================================================================
  enlazarEventos() {
    // El contenido se repinta, por eso se usa un solo listener en el contenedor
    this.$('tasksView').addEventListener('click', (e) => {
      const el = e.target.closest('[data-accion]');
      if (!el) return;
      const id = el.dataset.id;
      switch (el.dataset.accion) {
        case 'toggle-tarea': this._alternarTarea(id); break;
        case 'enfocar':
          this.tareaEnfoqueId = this.tareaEnfoqueId === id ? null : id;   // clic otra vez = dejar de enfocar
          this.render();
          break;
        case 'editar-tarea': {
          const t = this.estado.tareas.find(x => x.id === id);
          if (t) this.modales.abrirTarea(t);
          break;
        }
        case 'eliminar-tarea': {
          const t = this.estado.tareas.find(x => x.id === id);
          if (t) this.modales.abrirEliminar(t, 'tarea');
          break;
        }
        case 'ver-completadas':
          this.completadasAbiertas = !this.completadasAbiertas;
          this.render();
          break;
      }
    });
  }
}
