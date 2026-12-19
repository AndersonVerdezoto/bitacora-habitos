// js/ui/BovedaView.js
// Hoguera, Escudos de Hielo e hitos. Solo lectura: la lógica vive en ProgresoManager.
import { hoguera } from './Icons.js';

export class BovedaView {
  constructor({ getProgreso }) { this.getProgreso = getProgreso; }
  enfocarFormulario() {}
  enlazarEventos() {}
  render() {
    const p = this.getProgreso(), h = p.hoguera();
    const dato = (valor, texto) => `<div class="stat-card"><div class="stat-value">${valor}</div><div class="stat-label">${texto}</div></div>`;
    document.getElementById('vaultView').innerHTML = `
      <div class="panel">
        <div class="title-group">${hoguera(p.puntosDia(), 64)}<h3 class="section-title">Hoguera</h3></div>
        <p class="section-sub">${h.puntos} / ${h.meta} pts para el próximo Escudo de Hielo (máximo 2).</p>
        <div class="rank-bar"><div class="rank-bar-fill" style="width:${h.porcentaje}%"></div></div>
        <div class="stats-grid">${dato(p.escudos, 'Escudos de Hielo')}${dato(p.racha(), 'Racha protegida')}
          ${dato(p.mejorRacha(), 'Mejor racha')}${dato(p.chispas, 'Puntos totales')}</div>
      </div>`;
  }
}
