// js/ui/BovedaView.js
// Hoguera, Escudos de Hielo e hitos. Solo lectura: la lógica vive en ProgresoManager.
export class BovedaView {
  constructor({ getProgreso }) { this.getProgreso = getProgreso; }
  enfocarFormulario() {}
  enlazarEventos() {}
  render() {
    const p = this.getProgreso(), h = p.hoguera();
    const dato = (valor, texto) => `<div class="stat-card"><div class="stat-value">${valor}</div><div class="stat-label">${texto}</div></div>`;
    document.getElementById('vaultView').innerHTML = `
      <div class="panel">
        <h3 class="section-title">Hoguera</h3>
        <p class="section-sub">${h.puntos} / ${h.meta} Chispas para el próximo Escudo de Hielo (máximo 2).</p>
        <div class="rank-bar"><div class="rank-bar-fill" style="width:${h.porcentaje}%"></div></div>
        <div class="stats-grid">${dato(p.escudos, 'Escudos de Hielo')}${dato(p.racha(), 'Racha protegida')}
          ${dato(p.mejorRacha(), 'Mejor racha')}${dato(p.chispas, 'Chispas totales')}</div>
      </div>`;
  }
}
