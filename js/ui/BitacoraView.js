// js/ui/BitacoraView.js
// Vista "Bitácora": cabecera del hábito seleccionado, rango y barra de progreso hacia el siguiente,
// mapa de calor anual (candado estricto de fechas, clic derecho para notas), estadísticas y panel del reloj.
// Pinta el DOM y reacciona a los clics; no guarda datos por su cuenta: usa lo que le inyecta UI.js.

import { hoyStr, formatearFecha } from '../Habito.js';
import { escapeHtml, MESES, textoGanancia, textoReversion } from './Utils.js';

export class BitacoraView {
  /**
   * @param {object}   deps
   * @param {Function} deps.icono                   icono(nombre, tam) -> SVG (js/ui/Icons.js)
   * @param {object}   deps.modales                 ModalManager (abre el editor de hábito y el detalle del día)
   * @param {object}   deps.timerPanel              TimerPanel (HTML y botones del reloj)
   * @param {Function} deps.getProgreso             () => ProgresoManager vivo
   * @param {Function} deps.esPrivado               () => true si está activo el modo privado
   * @param {Function} deps.getHabitoSeleccionado   () => hábito (o adicción) seleccionado, o null
   * @param {Function} deps.guardar                 () => guarda el estado
   * @param {Function} deps.renderTodo              () => repinta toda la app
   * @param {Function} deps.toast                   (texto) => aviso flotante
   */
  constructor({ icono, modales, timerPanel, getProgreso, esPrivado, getHabitoSeleccionado, guardar, renderTodo, toast }) {
    this.icono = icono;
    this.modales = modales;
    this.timerPanel = timerPanel;
    this._getProgreso = getProgreso;
    this._esPrivado = esPrivado;
    this._getHabitoSeleccionado = getHabitoSeleccionado;
    this.guardar = guardar;
    this.renderTodo = renderTodo;
    this.toast = toast;

    // Animación de subida de rango: id del hábito -> "min" del último rango mostrado
    this.rangoPrevio = new Map();
  }

  get esPrivado() { return this._esPrivado(); }
  get progreso() { return this._getProgreso(); }
  habitoSeleccionado() { return this._getHabitoSeleccionado(); }
  $(id) { return document.getElementById(id); }

  /** UI.js lo llama al eliminar un hábito. */
  olvidar(id) { this.rangoPrevio.delete(id); }

  /** UI.js lo llama al restaurar un respaldo. */
  reiniciar() { this.rangoPrevio.clear(); }

  // =====================================================================
  // Pintado: cabecera, rango, mapa de calor, estadísticas y reloj
  // =====================================================================
  render() {
    const panel = this.$('mainPanel');
    const habito = this.habitoSeleccionado();
    if (!habito) {
      panel.innerHTML = `
        <div class="empty-state">
          <div class="big">${this.icono(this.esPrivado ? 'shield' : 'book', 36)}</div>
          <div>${this.esPrivado ? 'Añade lo que quieres superar para empezar tu registro.' : 'Añade un hábito para empezar tu bitácora del año.'}</div>
        </div>`;
      return;
    }

    const anio = new Date().getFullYear();
    const ene1 = new Date(anio, 0, 1);
    const dic31 = new Date(anio, 11, 31);
    const hoy = new Date();
    const hoyS = hoyStr();

    // La cuadrícula empieza en lunes
    const desfase = (ene1.getDay() + 6) % 7;
    const inicio = new Date(ene1);
    inicio.setDate(inicio.getDate() - desfase);

    let celdasHtml = '', mesesHtml = '';
    const cursor = new Date(inicio);
    let columnas = 0, ultimoMes = -1;

    while (cursor <= dic31) {
      let colHtml = '', mesCol = null;
      for (let fila = 0; fila < 7; fila++) {
        const enAnio = cursor.getFullYear() === anio;
        const ds = formatearFecha(cursor);
        const esFuturo = cursor > hoy;
        const esHoy = ds === hoyS;
        const bloqueado = enAnio && !esFuturo && ds < habito.fechaCreacion;   // antes de crear el hábito
        const hecho = enAnio && habito.estaCompletado(ds);
        const tieneNota = enAnio && !!habito.obtenerNota(ds);
        // Día pasado, no marcado y posterior a la creación: ya no se puede marcar (candado estricto)
        const perdido = enAnio && !esFuturo && !bloqueado && !esHoy && !hecho;
        if (enAnio && fila === 0) mesCol = cursor.getMonth();

        if (!enAnio) {
          colHtml += `<div class="cell" style="visibility:hidden"></div>`;
        } else {
          const color = this.esPrivado ? 'var(--accent)' : habito.color;
          let titulo;
          if (bloqueado) titulo = `${ds} · antes de crear este hábito`;
          else if (esFuturo) titulo = `${ds} · aún no llega`;
          else if (esHoy) titulo = `${ds} · hoy`;
          else titulo = `${ds} · solo hoy se puede marcar`;
          if (tieneNota) titulo += ' · tiene nota';
          // Solo "Hoy" es interactivo (role=button + foco); las demás celdas solo abren la nota con clic derecho
          colHtml += `<div class="cell${hecho ? ' done' : ''}${esFuturo ? ' future' : ''}${bloqueado ? ' locked' : ''}${perdido ? ' missed' : ''}${esHoy ? ' today' : ''}${tieneNota ? ' has-note' : ''}"
            style="--habit-color:${color}" data-date="${ds}" ${esHoy ? 'role="button" tabindex="0"' : ''} title="${titulo}"></div>`;
        }
        cursor.setDate(cursor.getDate() + 1);
      }
      if (mesCol !== null && mesCol !== ultimoMes) { mesesHtml += `<div>${MESES[mesCol]}</div>`; ultimoMes = mesCol; }
      else { mesesHtml += `<div></div>`; }
      celdasHtml += colHtml;
      columnas++;
    }

    const { actual, mejor, total } = habito.calcularRacha();
    const diasTranscurridos = Math.floor((hoy - ene1) / 86400000) + 1;
    const pct = diasTranscurridos > 0 ? Math.round((total / diasTranscurridos) * 100) : 0;
    const nombreVisible = (habito.emoji ? habito.emoji + ' ' : '') + habito.nombre;

    // --- Rango y progreso hacia el siguiente ---
    const prog = habito.progresoRango();
    const rango = prog.actual;
    const previo = this.rangoPrevio.get(habito.id);
    const subio = previo !== undefined && rango.min > previo;   // solo anima si realmente subió de rango
    this.rangoPrevio.set(habito.id, rango.min);

    let textoRango;
    if (prog.siguiente) {
      const dias = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;
      const faltan = prog.faltan === 1 ? 'Falta 1 día' : `Faltan ${prog.faltan} días`;
      textoRango = `${prog.racha} / ${dias(prog.siguiente.min)} · ${faltan} para ${prog.siguiente.label}`;
    } else {
      textoRango = `${prog.racha} días · Rango máximo alcanzado`;
    }

    const descripcionHtml = habito.descripcion
      ? `<p class="habit-desc">${escapeHtml(habito.descripcion)}</p>` : '';
    const etiquetasHtml = habito.etiquetas.length
      ? `<div class="tag-row">${habito.etiquetas.map(t => `<span class="tag-pill">#${escapeHtml(t)}</span>`).join('')}</div>` : '';

    const hint = this.esPrivado
      ? 'Clic en un día para ver su detalle y añadir una nota · solo hoy se puede marcar'
      : 'Solo puedes marcar el día de hoy · clic derecho en cualquier día para añadir una nota';

    panel.innerHTML = `
      <div class="habit-header">
        <div class="habit-title-block">
          <div class="title-group">
            <h2>${escapeHtml(nombreVisible)}</h2>
            <span class="rank-badge${subio ? ' rank-up' : ''}"><span class="rank-icon">${this.icono(rango.icono, 15)}</span>${rango.label}</span>
          </div>
          ${descripcionHtml}
          ${etiquetasHtml}
        </div>
        <div class="habit-actions">
          <span class="year-label mono">${anio}</span>
          <button type="button" class="icon-btn" id="noteTodayBtn" title="Nota de hoy" aria-label="Nota de hoy">${this.icono('note', 16)}</button>
          <button type="button" class="icon-btn" id="editHabitBtn" title="Editar" aria-label="Editar">${this.icono('pencil', 16)}</button>
        </div>
      </div>

      <div class="rank-progress">
        <div class="rank-bar"><div class="rank-bar-fill${subio ? ' rank-up' : ''}" style="width:${prog.porcentaje}%"></div></div>
        <div class="rank-text mono">${textoRango}</div>
      </div>

      <div class="heatmap-scroll">
        <div class="month-labels" style="grid-template-columns: repeat(${columnas}, var(--cell));">${mesesHtml}</div>
        <div class="heatmap" style="grid-template-columns: repeat(${columnas}, var(--cell));">${celdasHtml}</div>
      </div>
      <p class="heatmap-hint">${hint}</p>

      <div class="stats-grid">
        <div class="stat-card primary"><div class="stat-value">${actual}</div><div class="stat-label">Racha actual</div></div>
        <div class="stat-card"><div class="stat-value">${mejor}</div><div class="stat-label">Mejor racha</div></div>
        <div class="stat-card"><div class="stat-value">${total}</div><div class="stat-label">${this.esPrivado ? 'Días en victoria' : 'Días completados'}</div></div>
        <div class="stat-card"><div class="stat-value">${pct}%</div><div class="stat-label">Del año transcurrido</div></div>
      </div>
      ${this.timerPanel.html(habito)}
    `;

    // Botones de la cabecera del hábito
    this.$('editHabitBtn').addEventListener('click', () => this.modales.abrirHabito(habito));
    this.$('noteTodayBtn').addEventListener('click', () => this.modales.abrirDia(habito, hoyS));

    // Celdas:
    //  - Modo normal: clic en HOY marca/desmarca (con recompensa); otros días solo avisan del candado.
    //  - Modo privado: clic abre el detalle del día.
    //  - Clic derecho en cualquier día: abre la nota.
    panel.querySelectorAll('.cell[data-date]').forEach(celda => {
      const fecha = celda.dataset.date;
      const accion = () => {
        if (this.esPrivado) this.modales.abrirDia(habito, fecha);
        else if (fecha === hoyStr()) this.alternarHoy(habito);
        else this.toast('Solo puedes marcar el día de hoy · clic derecho para añadir una nota');
      };
      celda.addEventListener('click', accion);
      celda.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this.modales.abrirDia(habito, fecha);
      });
      if (celda.getAttribute('role') === 'button') {
        celda.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); accion(); }
        });
      }
    });

    this.timerPanel.enlazar(habito);   // botones del panel del reloj
  }

  /**
   * Marca o desmarca HOY (candado estricto en Habito) y conecta la recompensa con ProgresoManager:
   * al marcar suma XP y Sucres; al desmarcar por error los revierte.
   */
  alternarHoy(habito) {
    const hoy = hoyStr();
    if (habito.estaCompletado(hoy)) {
      const r = habito.desmarcar(hoy);
      if (!r.ok) { this.toast(r.motivo); return; }
      const g = this.progreso.revertirGanancia(r.recompensa.xp, r.recompensa.sucres);
      this.toast(textoReversion(g, 'Desmarcado'));
    } else {
      const r = habito.completar(hoy);
      if (!r.ok) { this.toast(r.motivo); return; }
      const g = this.progreso.registrarGanancia(r.recompensa.xp, r.recompensa.sucres);
      this.toast(textoGanancia(g));
    }
    this.guardar();
    this.renderTodo();
  }
}
