// js/ui/BovedaView.js
// Vista "Bóveda": nivel, barra de XP, saldo de Sucres, métricas globales, recompensas canjeables
// e historial de canjes. Pinta el DOM y reacciona a los clics; la economía vive en ProgresoManager.

import { Habito, hoyStr } from '../Habito.js';
import { escapeHtml, fechaCorta } from './Utils.js';

const CANJES_VISIBLES = 10;   // últimos canjes que muestra la Bóveda

export class BovedaView {
  /**
   * @param {object}   deps
   * @param {Function} deps.icono         icono(nombre, tam) -> SVG (js/ui/Icons.js)
   * @param {Function} deps.getEstado     () => estado vivo (se reemplaza al importar un respaldo)
   * @param {Function} deps.getProgreso   () => ProgresoManager vivo
   * @param {Function} deps.guardar       () => guarda el estado
   * @param {Function} deps.renderTodo    () => repinta toda la app
   * @param {Function} deps.toast         (texto) => aviso flotante
   */
  constructor({ icono, getEstado, getProgreso, guardar, renderTodo, toast }) {
    this.icono = icono;
    this._getEstado = getEstado;
    this._getProgreso = getProgreso;
    this.guardar = guardar;
    this.renderTodo = renderTodo;
    this.toast = toast;
  }

  get estado() { return this._getEstado(); }
  get progreso() { return this._getProgreso(); }
  $(id) { return document.getElementById(id); }

  /** Botón principal "+" en la Bóveda: lleva el cursor al formulario de recompensas. */
  enfocarFormulario() {
    const campo = this.$('vaultNameInput');
    if (campo) campo.focus();
  }

  // =====================================================================
  // Pintado
  // =====================================================================
  render() {
    const cont = this.$('vaultView');
    // Si ya estaba pintada, conserva lo que se estaba escribiendo en el formulario
    const previo = {
      nombre: (this.$('vaultNameInput') || {}).value || '',
      costo: (this.$('vaultCostInput') || {}).value || ''
    };

    const p = this.progreso;
    const n = p.calcularNivel();
    const hoy = hoyStr();
    const hechosHoy = this.estado.habitos.filter(h => h.estaCompletado(hoy)).length;
    const tareasHechas = this.estado.tareas.filter(t => t.completada).length;
    const segundos = this.estado.habitos.reduce((s, h) => s + h.tiempoTotal(), 0)
      + this.estado.tareas.reduce((s, t) => s + t.tiempoInvertido, 0);

    const recompensasHtml = p.recompensas.length
      ? p.recompensas.map(r => {
        const falta = r.costoSucres - p.sucres;
        const alcanza = falta <= 0;
        return `
          <div class="reward-row">
            <div class="reward-info">
              <span class="reward-name">${escapeHtml(r.nombre)}</span>
              <span class="reward-cost mono">${r.costoSucres} Sucres</span>
            </div>
            <button type="button" class="redeem-btn" data-accion="canjear" data-id="${r.id}" ${alcanza ? '' : 'disabled'}
              title="${alcanza ? 'Canjear' : `Te faltan ${falta} Sucres`}">Canjear</button>
            <button type="button" class="row-btn danger" data-accion="borrar-recompensa" data-id="${r.id}"
              aria-label="Eliminar ${escapeHtml(r.nombre)}" title="Eliminar recompensa">${this.icono('trash', 15)}</button>
          </div>`;
      }).join('')
      : '<div class="task-empty">Aún no tienes recompensas. Crea la primera: algo que quieras darte cuando lo merezcas.</div>';

    const canjes = p.historialCanjes.slice(-CANJES_VISIBLES).reverse();
    const historialHtml = canjes.length
      ? `<div class="history-list">${canjes.map(c => `
          <div class="history-row">
            <span>${escapeHtml(c.nombre)}</span>
            <span class="mono">${c.fecha ? fechaCorta(c.fecha.slice(0, 10)) + ' · ' : ''}−${c.costoSucres} Sucres</span>
          </div>`).join('')}</div>`
      : '<div class="task-empty">Todavía no has canjeado nada.</div>';

    cont.innerHTML = `
      <div class="panel">
        <div class="vault-top">
          <div class="vault-level">
            <div class="vault-eyebrow">Nivel</div>
            <div class="vault-level-num mono">${n.nivel}</div>
          </div>
          <div class="vault-xp">
            <div class="rank-bar"><div class="rank-bar-fill" style="width:${n.porcentaje}%"></div></div>
            <div class="rank-text mono">${n.xpEnNivel} / ${n.xpParaSiguiente} XP · faltan ${n.faltan} XP para el nivel ${n.nivel + 1}</div>
          </div>
          <div class="vault-balance">
            <div class="vault-eyebrow">Saldo</div>
            <div class="vault-balance-num mono">${p.sucres}</div>
            <div class="vault-eyebrow" style="margin-top:4px;">Sucres</div>
          </div>
        </div>
        <div class="stats-grid">
          <div class="stat-card primary"><div class="stat-value">${hechosHoy}/${this.estado.habitos.length}</div><div class="stat-label">Hábitos completados hoy</div></div>
          <div class="stat-card"><div class="stat-value">${tareasHechas}</div><div class="stat-label">Tareas completadas</div></div>
          <div class="stat-card"><div class="stat-value small">${Habito.formatearDuracion(segundos)}</div><div class="stat-label">Tiempo enfocado</div></div>
          <div class="stat-card"><div class="stat-value">${p.xp}</div><div class="stat-label">XP total</div></div>
        </div>
      </div>

      <div class="panel">
        <h3 class="section-title">Recompensas</h3>
        <p class="section-sub">Define lo que quieres darte y cuánto cuesta en Sucres.</p>
        <div class="reward-form">
          <input class="field-input" id="vaultNameInput" type="text" maxlength="40" autocomplete="off" placeholder="Ej. Una salida a comer">
          <input class="field-input mono" id="vaultCostInput" type="number" min="1" max="99999" placeholder="Sucres">
          <button type="button" class="solid-btn" data-accion="crear-recompensa">Crear</button>
        </div>
        <div class="form-error" id="vaultFormError" role="alert"></div>
        <div class="reward-list">${recompensasHtml}</div>
      </div>

      <div class="panel">
        <h3 class="section-title">Historial de canjes</h3>
        ${historialHtml}
      </div>
    `;

    this.$('vaultNameInput').value = previo.nombre;
    this.$('vaultCostInput').value = previo.costo;
  }

  // =====================================================================
  // Acciones
  // =====================================================================
  _crearRecompensa() {
    const r = this.progreso.agregarRecompensa(this.$('vaultNameInput').value, this.$('vaultCostInput').value);
    if (!r.ok) { this.$('vaultFormError').textContent = r.motivo; return; }
    // Se limpian los campos antes de repintar (renderBoveda conserva lo escrito)
    this.$('vaultNameInput').value = '';
    this.$('vaultCostInput').value = '';
    this.guardar();
    this.renderTodo();
    this.toast(`Recompensa creada: ${r.recompensa.nombre}`);
  }

  _canjear(id) {
    const r = this.progreso.canjearRecompensa(id);
    if (!r.ok) { this.toast(r.motivo); return; }
    this.guardar();
    this.renderTodo();
    this.toast(`Canjeaste: ${r.canje.nombre} · −${r.canje.costoSucres} Sucres`);
  }

  _borrarRecompensa(id) {
    if (this.progreso.eliminarRecompensa(id)) {
      this.guardar();
      this.renderTodo();
    }
  }

  // =====================================================================
  // Eventos (se enlazan una sola vez)
  // =====================================================================
  enlazarEventos() {
    this.$('vaultView').addEventListener('click', (e) => {
      const el = e.target.closest('[data-accion]');
      if (!el) return;
      if (el.dataset.accion === 'crear-recompensa') this._crearRecompensa();
      else if (el.dataset.accion === 'canjear') this._canjear(el.dataset.id);
      else if (el.dataset.accion === 'borrar-recompensa') this._borrarRecompensa(el.dataset.id);
    });
    this.$('vaultView').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.target.id === 'vaultNameInput' || e.target.id === 'vaultCostInput')) {
        e.preventDefault();
        this._crearRecompensa();
      }
    });
  }
}
