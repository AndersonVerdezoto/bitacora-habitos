// js/ui/BitacoraView.js
// Mapa de calor global + lista compacta de hábitos. Los datos los recibe desde UI.js.
import { hoyStr, formatearFecha } from '../Habito.js';
import { hoguera } from './Icons.js';
import { escapeHtml, MESES, textoGanancia, textoReversion, fechaCorta } from './Utils.js';

export class BitacoraView {
  constructor(deps) {
    Object.assign(this, deps);      // icono, modales, timerPanel, getProgreso, getLista, esDesbloqueado, ...
    this.enfoqueId = null;          // hábito con reloj visible
    this.diaVisto = null;           // día cuyas notas se muestran
  }
  get progreso() { return this.getProgreso(); }
  $(id) { return document.getElementById(id); }
  actividadEnfocada() { return this.getLista().find(h => h.id === this.enfoqueId && h.modoTiempo !== 'check') || null; }
  olvidar(id) { if (this.enfoqueId === id) this.enfoqueId = null; }
  reiniciar() { this.enfoqueId = this.diaVisto = null; }

  _mapa() {
    const hoy = hoyStr(), anio = new Date().getFullYear();
    const c = new Date(anio, 0, 1, 12);
    c.setDate(c.getDate() - (c.getDay() + 6) % 7);          // empieza en lunes
    let celdas = '', meses = '', columnas = 0, ultimo = -1;
    while (c.getFullYear() <= anio) {
      let mes = null;
      for (let fila = 0; fila < 7; fila++) {
        const ds = formatearFecha(c);
        if (c.getFullYear() !== anio) celdas += '<div class="cell" style="visibility:hidden"></div>';
        else {
          if (fila === 0) mes = c.getMonth();
          const nota = this.getLista().some(h => h.obtenerNota(ds));
          const clases = ['cell', this.progreso.esActivo(ds) && 'done', this.progreso.estaCongelado(ds) && 'frozen',
            ds > hoy && 'future', ds === hoy && 'today', nota && 'has-note'].filter(Boolean).join(' ');
          celdas += `<div class="${clases}" data-date="${ds}" title="${ds} · ${this.progreso.puntosDia(ds)} pts"></div>`;
        }
        c.setDate(c.getDate() + 1);
      }
      meses += mes !== null && mes !== ultimo ? `<div>${MESES[ultimo = mes]}</div>` : '<div></div>';
      columnas++;
    }
    const cols = `style="grid-template-columns:repeat(${columnas},var(--cell))"`;
    return `<div class="heatmap-scroll"><div class="month-labels" ${cols}>${meses}</div><div class="heatmap" ${cols}>${celdas}</div></div>`;
  }

  _notas() {
    if (!this.diaVisto) return '';
    const notas = this.getLista().filter(h => h.obtenerNota(this.diaVisto))
      .map(h => `<p class="habit-desc"><b>${escapeHtml(h.nombre)}:</b> ${escapeHtml(h.obtenerNota(this.diaVisto))}</p>`).join('');
    return `<div class="day-notes"><b>${fechaCorta(this.diaVisto)}</b>
      <button type="button" class="row-btn" data-accion="cerrar-notas" title="Cerrar" aria-label="Cerrar notas">×</button>${notas || '<p class="habit-desc">Sin notas.</p>'}</div>`;
  }

  _fila(h) {
    const hecho = h.estaCompletado(hoyStr());
    const boton = (accion, icono, texto) =>
      `<button type="button" class="row-btn" data-accion="${accion}" title="${texto}" aria-label="${texto}">${this.icono(icono, 15)}</button>`;
    return `<div class="task-row" data-id="${h.id}">
      <button type="button" class="task-check prio-baja${hecho ? ' checked' : ''}" data-accion="marcar" aria-label="Marcar hoy">${hecho ? this.icono('check', 13) : ''}</button>
      <div class="task-body">
        <div class="task-name">${escapeHtml((h.emoji ? h.emoji + ' ' : '') + h.nombre)}</div>
        <div class="task-meta"><span class="meta-chip mono">${h.puntos} pts</span><span class="meta-chip mono">${Object.keys(h.completions).length} veces</span>
        ${h.etiquetas.map(t => `<span class="tag-pill">#${escapeHtml(t)}</span>`).join('')}</div>
      </div>
      <div class="habit-actions">${h.modoTiempo !== 'check' ? boton('enfocar', 'hourglass', 'Enfocar') : ''}
        ${boton('nota', 'note', 'Nota de hoy')}${boton('editar', 'pencil', 'Editar')}${boton('borrar', 'trash', 'Eliminar')}</div>
    </div>`;
  }

  render() {
    const panel = this.$('mainPanel');
    const lista = this.getLista(), foco = this.actividadEnfocada();
    const scroll = panel.querySelector('.heatmap-scroll')?.scrollLeft || 0;
    panel.innerHTML = `
      <div class="habit-header"><div class="title-group">${hoguera(this.progreso.puntosDia(), 40)}<h2>Racha: ${this.progreso.racha()} días</h2></div>
        <span class="year-label mono">Hoy ${this.progreso.puntosDia()} pts · Escudos ${this.progreso.escudos}</span></div>
      ${this._mapa()}${this._notas()}
      ${foco ? this.timerPanel.html(foco) : ''}
      <div class="task-list">${lista.map(h => this._fila(h)).join('') || '<div class="task-empty">Añade tu primer hábito.</div>'}</div>
      ${this.esDesbloqueado() ? '<button type="button" class="chip-btn" data-accion="apoyo">Apoyo rápido</button>' : ''}`;
    panel.querySelector('.heatmap-scroll').scrollLeft = scroll;
    if (foco) this.timerPanel.enlazar(foco);

    panel.onclick = (e) => {
      const celda = e.target.closest('.cell[data-date]');
      if (celda) { this.diaVisto = this.diaVisto === celda.dataset.date ? null : celda.dataset.date; this.render(); return; }
      const accion = e.target.closest('[data-accion]')?.dataset.accion;
      if (accion === 'apoyo') return this.modales.abrirApoyo();
      if (accion === 'cerrar-notas') { this.diaVisto = null; return this.render(); }
      const h = lista.find(x => x.id === e.target.closest('[data-id]')?.dataset.id);
      if (!accion || !h) return;
      if (accion === 'marcar') this.alternarHoy(h);
      else if (accion === 'nota') this.modales.abrirDia(h, hoyStr());
      else if (accion === 'editar') this.modales.abrirHabito(h);
      else if (accion === 'borrar') this.modales.abrirEliminar(h, 'habito');
      else { this.enfoqueId = this.enfoqueId === h.id ? null : h.id; this.render(); }
    };
  }

  alternarHoy(h) {
    if (h.estaCompletado(hoyStr())) {
      if (!h.desmarcar().ok) return;
      this.toast(textoReversion(this.progreso.revertir(h.id), 'Desmarcado'));
    } else {
      const r = h.completar();
      if (!r.ok) return;
      this.toast(textoGanancia(this.progreso.otorgar(h.id, r.recompensa.puntos)));
    }
    this.guardar();
    this.renderTodo();
  }
}
