// js/UI.js
// Se encarga de pintar el DOM, el tema y los eventos del usuario. Los modales viven en ui/ModalManager.js
// y los iconos SVG en ui/Icons.js; aquí solo se aplican los cambios que los modales le piden.
// No guarda datos por sí misma: le pide al storage (inyectado desde main.js) que lo haga.
// v2.1: la economía (XP, niveles, Sucres) vive en ProgresoManager; aquí solo se muestra y se conecta.

import { Habito, hoyStr, formatearFecha } from './Habito.js';
import { Tarea } from './Tarea.js';
import { Timer } from './Timer.js';
import { icono } from './ui/Icons.js';
import { ModalManager } from './ui/ModalManager.js';
import { escapeHtml, MESES, MESES_COMPLETOS } from './ui/Utils.js';

// =====================================================================
// Constantes
// =====================================================================
const VERSION_APP = '2.1.0';
const PALETA = ['#5D9C8C', '#D9A441', '#C1573F', '#7B8FC9', '#B06BA8', '#6FA85D', '#D48A3E'];
const CIRC_ANILLO = 2 * Math.PI * 16;
const ANCHO_MOVIL = 760;                    // px: por debajo, la barra lateral es un panel superpuesto
const CANJES_VISIBLES = 10;                 // últimos canjes que muestra la Bóveda
const TEXTO_PRIORIDAD = { baja: 'Baja', media: 'Media', alta: 'Alta' };
const ORDEN_PRIORIDAD = { alta: 0, media: 1, baja: 2 };   // para ordenar las pendientes

const FRASES = [
  'No estás rompiendo una racha: estás construyendo una vida distinta a la de ayer.',
  'El impulso dura minutos. La persona que quieres ser dura toda la vida.',
  'Cerrar la pestaña también es un acto de disciplina — nadie más lo ve, pero tú sí lo sabes.',
  'Recaer no borra el progreso, solo lo pausa. Vuelve a marcar la casilla de hoy.',
  'La soledad y el aburrimiento piden pornografía; tú puedes pedirles otra cosa.',
  'No necesitas ser perfecto, necesitas seguir intentándolo un día más.',
  'Lo que resistes hoy te fortalece mañana.',
  'Tu mejor racha todavía no ha llegado — hoy puede volver a ser el día uno.',
  'Cada día limpio es una prueba de que puedes elegir distinto.',
  'Esta casilla la marcas solo para ti. Eso la hace más real que cualquier otra cosa.'
];

export class UI {
  /**
   * @param {object} estado     Estado de la app (lo crea StorageManager.cargar()).
   * @param {object} storage    Clase StorageManager (inyectada desde main.js).
   * @param {object} [progreso] ProgresoManager (inyectado desde main.js). Vive dentro del estado,
   *                            así al importar un respaldo se reemplaza junto con todo lo demás.
   */
  constructor(estado, storage, progreso = null) {
    this.estado = estado;
    this.storage = storage;
    if (progreso) this.estado.progreso = progreso;
    if (!Array.isArray(this.estado.tareas)) this.estado.tareas = [];

    this.vista = 'bitacora';   // 'bitacora' | 'tareas' | 'boveda'
    this.modo = 'normal';      // 'normal' | 'private'
    this.fraseIdx = 0;
    this.fechaRender = hoyStr();              // para detectar el cambio de día (medianoche)

    // --- Modales (js/ui/ModalManager.js) ---
    // Reciben lo que necesitan por inyección; los datos se cambian aquí, en los métodos "_aplicar...".
    this.modales = new ModalManager({
      storage,
      getEstado: () => this.estado,          // función: el estado se reemplaza al importar un respaldo
      getLista: () => this.lista,
      esPrivado: () => this.esPrivado,
      getHabitoSeleccionado: () => this.habitoSeleccionado(),
      acciones: {
        cerrarMenuPerfil: () => this._alternarMenuPerfil(false),
        alGuardarHabito: (datos, editId) => this._aplicarHabito(datos, editId),
        alGuardarTarea: (datos, editId) => this._aplicarTarea(datos, editId),
        alEliminar: (id, tipo) => this._eliminarItem(id, tipo),
        alAlternarHoy: (habito) => this._alternarHoy(habito),
        alGuardarNota: (habito, fecha, texto) => this._guardarNotaDia(habito, fecha, texto),
        alGuardarPerfil: (perfil) => this._aplicarPerfil(perfil),
        alEntrarModoPrivado: () => this._entrarModoPrivado(),
        alRestaurar: (nuevoEstado) => this._restaurarEstado(nuevoEstado)
      }
    });

    // --- Vista Tareas ---
    this.tareaEnfoqueId = null;          // tarea cuyo temporizador se muestra arriba
    this.completadasAbiertas = false;    // sección "Completadas" colapsada por defecto

    // --- Relojes ---
    this.timers = new Map();   // id (hábito o tarea) -> Timer (siguen corriendo aunque cambies de vista)
    this.audioCtx = null;      // contexto de Web Audio (se crea al pulsar Iniciar)

    // --- Animación de subida de rango ---
    this.rangoPrevio = new Map();   // id del hábito -> "min" del último rango mostrado

    this._toastTimer = null;
  }

  // =====================================================================
  // Arranque
  // =====================================================================
  iniciar() {
    this._pintarIconosEstaticos();
    this._iniciarTema();
    this._iniciarSidebar();
    this._enlazarEventos();
    this.renderTodo();
    // Cada minuto: si cambió el día, se repinta todo (así "Hoy" es siempre el día correcto)
    setInterval(() => {
      if (hoyStr() !== this.fechaRender) this.renderTodo();
      else this.renderSaludo();
    }, 60000);
  }

  renderTodo() {
    this.fechaRender = hoyStr();
    this.renderSaludo();
    this.renderLista();
    this.renderVista();
    this._actualizarMenu();
    this._actualizarNav();
  }

  /** Dibuja solo la vista activa (los ids del panel del reloj nunca se repiten). */
  renderVista() {
    const v = this.vista;
    this.$('mainPanel').hidden = v !== 'bitacora';
    this.$('tasksView').hidden = v !== 'tareas';
    this.$('vaultView').hidden = v !== 'boveda';
    if (v !== 'bitacora') this.$('mainPanel').innerHTML = '';
    if (v !== 'tareas') this.$('tasksView').innerHTML = '';
    if (v !== 'boveda') this.$('vaultView').innerHTML = '';
    if (v === 'bitacora') this.renderPanel();
    else if (v === 'tareas') this.renderTareas();
    else this.renderBoveda();
  }

  /** Rellena todos los elementos de index.html que llevan data-icono="nombre" (y data-tam opcional). */
  _pintarIconosEstaticos() {
    document.querySelectorAll('[data-icono]').forEach(el => {
      el.innerHTML = icono(el.dataset.icono, Number(el.dataset.tam) || 18);
    });
  }

  // =====================================================================
  // Helpers de acceso según el modo (normal / privado)
  // =====================================================================
  get esPrivado() { return this.modo === 'private'; }
  get progreso() { return this.estado.progreso; }
  get lista() { return this.esPrivado ? this.estado.adicciones : this.estado.habitos; }
  get seleccionadoId() { return this.esPrivado ? this.estado.seleccionadoAdiccion : this.estado.seleccionado; }
  set seleccionadoId(id) {
    if (this.esPrivado) this.estado.seleccionadoAdiccion = id;
    else this.estado.seleccionado = id;
  }
  habitoSeleccionado() { return this.lista.find(h => h.id === this.seleccionadoId) || null; }
  $(id) { return document.getElementById(id); }
  _guardar() { this.storage.guardar(this.estado); }
  _esMovil() { return window.matchMedia(`(max-width: ${ANCHO_MOVIL}px)`).matches; }

  /** "2026-12-03" -> "3 dic". */
  _fechaCorta(iso) {
    const [, m, d] = String(iso).split('-');
    if (!m || !d) return '';
    return `${Number(d)} ${MESES[Number(m) - 1]}`;
  }

  // =====================================================================
  // Aviso flotante (toast) y textos de ganancia
  // =====================================================================
  _toast(texto) {
    const el = this.$('toast');
    el.textContent = texto;
    el.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
  }

  /** "+15 XP · +15 Sucres" (y "¡Nivel 3!" si subió de nivel). */
  _textoGanancia(g) {
    let texto = `+${g.xp} XP · +${g.sucres} Sucres`;
    if (g.subioNivel) texto += ` · ¡Nivel ${g.nivelDespues}!`;
    return texto;
  }

  _textoReversion(g, prefijo) {
    let texto = `${prefijo} · −${g.xp} XP · −${g.sucres} Sucres`;
    if (g.bajoNivel) texto += ` · Nivel ${g.nivelDespues}`;
    return texto;
  }

  // =====================================================================
  // Barra lateral (abrir / contraer) y pestañas
  // =====================================================================
  _iniciarSidebar() {
    const guardado = this.storage.cargarSidebar();
    // En pantallas pequeñas arranca contraída; en escritorio recuerda lo último que elegiste
    const inicial = this._esMovil() ? 'collapsed' : (guardado === 'collapsed' ? 'collapsed' : 'open');
    this._fijarSidebar(inicial, false);
  }

  _fijarSidebar(estado, recordar = true) {
    this.$('app').setAttribute('data-sidebar', estado);
    if (recordar && !this._esMovil()) this.storage.guardarSidebar(estado);
  }

  _alternarSidebar() {
    const contraida = this.$('app').getAttribute('data-sidebar') === 'collapsed';
    this._fijarSidebar(contraida ? 'open' : 'collapsed');
  }

  /** Cambia de pestaña (Bitácora / Tareas / Bóveda). En modo privado no hay pestañas. */
  _cambiarVista(vista) {
    if (this.esPrivado || !['bitacora', 'tareas', 'boveda'].includes(vista)) return;
    this.vista = vista;
    this.renderTodo();
    if (this._esMovil()) this._fijarSidebar('collapsed', false);
  }

  /** Marca la pestaña activa, actualiza contadores y el texto del botón principal. */
  _actualizarNav() {
    const privado = this.esPrivado;
    this.$('sidebarNav').hidden = privado;
    this.$('sidebarNav').querySelectorAll('[data-vista]').forEach(b => {
      const activa = b.dataset.vista === this.vista;
      b.classList.toggle('active', activa);
      if (activa) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });

    const pendientes = this.estado.tareas.filter(t => !t.completada).length;
    const badge = this.$('navTasksCount');
    badge.textContent = String(pendientes);
    badge.hidden = pendientes === 0;
    this.$('navVaultBalance').textContent = `${this.progreso.sucres} Sucres`;

    // El botón principal cambia según la pestaña
    const etiquetas = { bitacora: 'Añadir hábito', tareas: 'Nueva tarea', boveda: 'Nueva recompensa' };
    this.$('addBtnLabel').textContent = privado ? 'Añadir adicción' : etiquetas[this.vista];

    // La lista de hábitos de la barra lateral solo tiene sentido en la Bitácora
    const enBitacora = this.vista === 'bitacora';
    this.$('listHead').hidden = !enBitacora;
    this.$('habitList').hidden = !enBitacora;
  }

  /** Botón principal "+": crea hábito, tarea o enfoca el formulario de recompensas. */
  _accionCrear() {
    if (this.esPrivado || this.vista === 'bitacora') {
      this.modales.abrirHabito();
    } else if (this.vista === 'tareas') {
      this.modales.abrirTarea();
    } else {
      if (this._esMovil()) this._fijarSidebar('collapsed', false);
      const campo = this.$('vaultNameInput');
      if (campo) campo.focus();
    }
  }

  // =====================================================================
  // Menú flotante del perfil
  // =====================================================================
  _alternarMenuPerfil(forzar) {
    const menu = this.$('profileMenu');
    const abrir = typeof forzar === 'boolean' ? forzar : menu.hidden;
    menu.hidden = !abrir;
    this.$('profileTrigger').setAttribute('aria-expanded', String(abrir));
    this.$('profileTrigger').classList.toggle('open', abrir);
  }

  /** Actualiza las partes del menú que dependen del estado (nivel, Sucres, modo privado, tema). */
  _actualizarMenu() {
    this.$('menuPrivateLabel').textContent = this.esPrivado ? 'Salir del modo privado' : 'Modo privado';
    this.$('menuChangelog').textContent = `v${VERSION_APP} · Registro de cambios`;

    const n = this.progreso.calcularNivel();
    this.$('mpLevel').textContent = `Nivel ${n.nivel}`;
    this.$('mpSucres').textContent = `${this.progreso.sucres} Sucres`;
    this.$('mpBar').style.width = `${n.porcentaje}%`;
    this.$('mpXp').textContent = `${n.xpEnNivel} / ${n.xpParaSiguiente} XP`;
    this.$('sidebarLevel').textContent = `Nv ${n.nivel}`;
    this._actualizarTemaUI();
  }

  // =====================================================================
  // Saludo, anillo diario y estado del header
  // =====================================================================
  renderSaludo() {
    const ahora = new Date();
    const hora = ahora.getHours();
    let saludo, iconoMomento;
    if (hora >= 5 && hora < 12) { saludo = 'Buenos días'; iconoMomento = 'sun'; }
    else if (hora >= 12 && hora < 19) { saludo = 'Buenas tardes'; iconoMomento = 'sunset'; }
    else { saludo = 'Buenas noches'; iconoMomento = 'moon'; }

    const { nombre, estado } = this.estado.perfil;
    const nombreVisible = nombre || 'Anderson';

    this.$('greetDate').textContent = `${ahora.getDate()} de ${MESES_COMPLETOS[ahora.getMonth()]} de ${ahora.getFullYear()}`;
    this.$('greetLine').textContent = `${saludo}, ${nombreVisible}`;
    this.$('greetIcon').innerHTML = icono(iconoMomento, 30);

    const sub = this.$('greetSub');
    sub.title = '';
    if (this.esPrivado) {
      sub.textContent = FRASES[this.fraseIdx];
      sub.title = 'Toca para otra frase';
    } else if (this.vista === 'tareas') {
      sub.textContent = 'Tareas puntuales: se hacen una vez y dan recompensa.';
    } else if (this.vista === 'boveda') {
      sub.textContent = 'Canjea tus Sucres por recompensas que tú mismo defines.';
    } else {
      sub.textContent = 'Registra tus hábitos, un día a la vez.';
    }

    const lineaEstado = this.$('statusLine');
    if (estado && estado.trim()) {
      this.$('statusText').textContent = estado.trim();
      lineaEstado.hidden = false;
    } else {
      lineaEstado.hidden = true;
    }

    // Cabecera de perfil de la barra lateral
    this.$('sidebarName').textContent = nombreVisible;
    this.$('sidebarAvatar').textContent = nombreVisible.trim().charAt(0).toUpperCase() || 'A';
    this._renderAnillo();
  }

  /** Anillo de progreso: hábitos normales completados hoy. */
  _renderAnillo() {
    const hoy = hoyStr();
    const total = this.estado.habitos.length;
    const hechos = this.estado.habitos.filter(h => h.estaCompletado(hoy)).length;
    const pct = total > 0 ? Math.round((hechos / total) * 100) : 0;
    const circulo = this.$('dayRingProgress');
    circulo.setAttribute('stroke-dasharray', CIRC_ANILLO.toFixed(2));
    circulo.setAttribute('stroke-dashoffset', (total > 0 ? CIRC_ANILLO * (1 - pct / 100) : CIRC_ANILLO).toFixed(2));
    this.$('dayRingLabel').textContent = `${hechos}/${total}`;
    this.$('dayRing').title = total > 0
      ? `${hechos} de ${total} hábitos completados hoy (${pct}%)`
      : 'Añade hábitos para ver tu progreso diario';
  }

  // =====================================================================
  // Barra lateral: lista de hábitos
  // =====================================================================
  renderLista() {
    const contenedor = this.$('habitList');
    this.$('panelTitle').textContent = this.esPrivado ? 'Tus adicciones' : 'Tus hábitos';
    this.$('supportBtn').hidden = !this.esPrivado;

    contenedor.innerHTML = '';
    if (this.lista.length === 0) {
      contenedor.innerHTML = `<div class="habits-empty">${this.esPrivado ? 'Aún no registras nada aquí.' : 'Aún no tienes hábitos.'}<br>Pulsa "${this.esPrivado ? 'Añadir adicción' : 'Añadir hábito'}" para empezar.</div>`;
      return;
    }

    const ultimo = this.lista.length - 1;
    this.lista.forEach((h, i) => {
      const fila = document.createElement('div');
      fila.className = 'habit-row' + (h.id === this.seleccionadoId ? ' active' : '');
      fila.setAttribute('role', 'button');
      fila.tabIndex = 0;
      fila.style.setProperty('--habit-color', this.esPrivado ? 'var(--accent)' : h.color);

      const { actual } = h.calcularRacha();
      const nombreVisible = (h.emoji ? h.emoji + ' ' : '') + h.nombre;
      fila.innerHTML = `
        <span class="habit-dot"></span>
        <span class="habit-name">${escapeHtml(nombreVisible)}</span>
        <span class="habit-streak mono">${actual > 0 ? icono('flame', 13) + actual : ''}</span>
        <span class="habit-tools">
          <button type="button" class="row-btn" data-accion="subir" aria-label="Subir" title="Subir" ${i === 0 ? 'disabled' : ''}>${icono('arrowUp', 14)}</button>
          <button type="button" class="row-btn" data-accion="bajar" aria-label="Bajar" title="Bajar" ${i === ultimo ? 'disabled' : ''}>${icono('arrowDown', 14)}</button>
          <button type="button" class="row-btn danger" data-accion="eliminar" aria-label="Eliminar ${escapeHtml(h.nombre)}" title="Eliminar">${icono('trash', 14)}</button>
        </span>
      `;

      const seleccionar = () => {
        this.seleccionadoId = h.id;
        this._guardar();
        this.renderTodo();
        if (this._esMovil()) this._fijarSidebar('collapsed', false);   // en móvil cierra el panel al elegir
      };

      fila.addEventListener('click', (e) => {
        const boton = e.target.closest('[data-accion]');
        if (!boton) { seleccionar(); return; }
        e.stopPropagation();
        if (boton.disabled) return;
        if (boton.dataset.accion === 'subir') this._moverHabito(i, -1);
        else if (boton.dataset.accion === 'bajar') this._moverHabito(i, 1);
        else if (boton.dataset.accion === 'eliminar') this.modales.abrirEliminar(h, 'habito');
      });
      fila.addEventListener('keydown', (e) => {
        if (e.target === fila && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); seleccionar(); }
      });
      contenedor.appendChild(fila);
    });
  }

  /** Cambia de lugar un hábito en la lista (-1 = subir, 1 = bajar) y guarda el nuevo orden. */
  _moverHabito(indice, delta) {
    const lista = this.lista;
    const destino = indice + delta;
    if (destino < 0 || destino >= lista.length) return;
    [lista[indice], lista[destino]] = [lista[destino], lista[indice]];
    this._guardar();
    this.renderLista();
  }

  // =====================================================================
  // VISTA BITÁCORA: cabecera, rango, mapa de calor, estadísticas y reloj
  // =====================================================================
  renderPanel() {
    const panel = this.$('mainPanel');
    const habito = this.habitoSeleccionado();
    if (!habito) {
      panel.innerHTML = `
        <div class="empty-state">
          <div class="big">${icono(this.esPrivado ? 'shield' : 'book', 36)}</div>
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
            <span class="rank-badge${subio ? ' rank-up' : ''}"><span class="rank-icon">${icono(rango.icono, 15)}</span>${rango.label}</span>
          </div>
          ${descripcionHtml}
          ${etiquetasHtml}
        </div>
        <div class="habit-actions">
          <span class="year-label mono">${anio}</span>
          <button type="button" class="icon-btn" id="noteTodayBtn" title="Nota de hoy" aria-label="Nota de hoy">${icono('note', 16)}</button>
          <button type="button" class="icon-btn" id="editHabitBtn" title="Editar" aria-label="Editar">${icono('pencil', 16)}</button>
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
      ${this._htmlTimer(habito)}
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
        else if (fecha === hoyStr()) this._alternarHoy(habito);
        else this._toast('Solo puedes marcar el día de hoy · clic derecho para añadir una nota');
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

    this._enlazarTimer(habito);   // botones del panel del reloj
  }

  /**
   * Marca o desmarca HOY (candado estricto en Habito) y conecta la recompensa con ProgresoManager:
   * al marcar suma XP y Sucres; al desmarcar por error los revierte.
   */
  _alternarHoy(habito) {
    const hoy = hoyStr();
    if (habito.estaCompletado(hoy)) {
      const r = habito.desmarcar(hoy);
      if (!r.ok) { this._toast(r.motivo); return; }
      const g = this.progreso.revertirGanancia(r.recompensa.xp, r.recompensa.sucres);
      this._toast(this._textoReversion(g, 'Desmarcado'));
    } else {
      const r = habito.completar(hoy);
      if (!r.ok) { this._toast(r.motivo); return; }
      const g = this.progreso.registrarGanancia(r.recompensa.xp, r.recompensa.sucres);
      this._toast(this._textoGanancia(g));
    }
    this._guardar();
    this.renderTodo();
  }

  // =====================================================================
  // Cambios que piden los modales (los formularios viven en ModalManager)
  // =====================================================================

  /** Crea o actualiza un hábito con los datos ya validados por el modal. */
  _aplicarHabito(datos, editId) {
    const { nombre, emoji, descripcion, etiquetas, modoTiempo, timerMinutos } = datos;

    if (editId) {
      // --- Edición: no se tocan completions, notas ni tiempos registrados ---
      const h = this.lista.find(x => x.id === editId);
      if (h) {
        h.nombre = nombre;
        h.emoji = emoji;
        h.descripcion = descripcion;
        h.etiquetas = etiquetas;
        h.modoTiempo = modoTiempo;
        h.timerMinutos = timerMinutos;
        this._descartarTimer(h.id);   // el reloj se vuelve a crear con el modo/duración nuevos
      }
    } else {
      // --- Creación ---
      const nuevo = new Habito({
        nombre, emoji, descripcion, etiquetas, modoTiempo, timerMinutos,
        color: PALETA[this.lista.length % PALETA.length],
        fechaCreacion: hoyStr()
      });
      this.lista.push(nuevo);
      this.seleccionadoId = nuevo.id;
    }

    this._guardar();
    this.renderTodo();
  }

  /** Elimina un hábito, adicción o tarea (el modal ya pidió la confirmación). */
  _eliminarItem(id, tipo) {
    this._descartarTimer(id);   // detiene su reloj si estaba corriendo
    if (tipo === 'tarea') {
      this.estado.tareas = this.estado.tareas.filter(t => t.id !== id);
      if (this.tareaEnfoqueId === id) this.tareaEnfoqueId = null;
    } else {
      this.rangoPrevio.delete(id);
      const restantes = this.lista.filter(h => h.id !== id);
      if (this.esPrivado) this.estado.adicciones = restantes;
      else this.estado.habitos = restantes;
      if (this.seleccionadoId === id) this.seleccionadoId = restantes[0] ? restantes[0].id : null;
    }
    this._guardar();
    this.renderTodo();
  }

  /** Guarda la nota de un día (el modal del día ya la validó) y repinta el panel. */
  _guardarNotaDia(habito, fecha, texto) {
    habito.guardarNota(fecha, texto);
    this._guardar();
    this.renderPanel();
  }

  // =====================================================================
  // VISTA TAREAS
  // =====================================================================

  /** Tarea cuyo temporizador se muestra arriba (solo si sigue pendiente y tiene cuenta regresiva). */
  _tareaEnfoque() {
    const t = this.estado.tareas.find(x => x.id === this.tareaEnfoqueId);
    return t && !t.completada && t.modoTiempo === 'cuenta' ? t : null;
  }

  renderTareas() {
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
        <div class="focus-title">${icono('hourglass', 14)}<span>Enfocado en: <b>${escapeHtml(enfoque.nombre)}</b></span></div>
        ${this._htmlTimer(enfoque)}
      </div>` : '';

    const pendientesHtml = pendientes.length
      ? `<div class="task-list">${pendientes.map(t => this._htmlFilaTarea(t)).join('')}</div>`
      : '<div class="task-empty">No tienes tareas pendientes. Pulsa "Nueva tarea" para añadir una.</div>';

    const completadasHtml = completadas.length ? `
      <button type="button" class="task-section-toggle" data-accion="ver-completadas" aria-expanded="${this.completadasAbiertas}">
        <span class="chev-open">${icono('chevronRight', 14)}</span>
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

    if (enfoque) this._enlazarTimer(enfoque);
  }

  /** HTML de una fila de tarea (pendiente o completada). */
  _htmlFilaTarea(t) {
    const hecha = t.completada;
    const puedeReabrir = hecha && t.fechaCompletada === hoyStr();
    const etiquetas = t.etiquetas.map(e => `<span class="tag-pill">#${escapeHtml(e)}</span>`).join('');
    const chips = [
      `<span class="meta-chip prio-${t.prioridad}">${icono('flag', 12)}${TEXTO_PRIORIDAD[t.prioridad]}</span>`,
      t.modoTiempo === 'cuenta' ? `<span class="meta-chip mono">${icono('hourglass', 12)}${t.timerMinutos} min</span>` : '',
      t.tiempoInvertido > 0 ? `<span class="meta-chip mono">${icono('clock', 12)}${Habito.formatearDuracion(t.tiempoInvertido)}</span>` : '',
      hecha && t.fechaCompletada ? `<span class="meta-chip">${icono('check', 12)}${this._fechaCorta(t.fechaCompletada)}</span>` : ''
    ].join('');

    let titulo = 'Completar tarea';
    if (hecha) titulo = puedeReabrir ? 'Reabrir tarea' : 'Solo puedes reabrir tareas completadas hoy';
    const nombre = escapeHtml(t.nombre);

    const herramientas = [
      !hecha && t.modoTiempo === 'cuenta'
        ? `<button type="button" class="row-btn" data-accion="enfocar" data-id="${t.id}" aria-label="Enfocar ${nombre}" title="Enfocar con temporizador">${icono('hourglass', 15)}</button>` : '',
      !hecha
        ? `<button type="button" class="row-btn" data-accion="editar-tarea" data-id="${t.id}" aria-label="Editar ${nombre}" title="Editar">${icono('pencil', 15)}</button>` : '',
      `<button type="button" class="row-btn danger" data-accion="eliminar-tarea" data-id="${t.id}" aria-label="Eliminar ${nombre}" title="Eliminar">${icono('trash', 15)}</button>`
    ].join('');

    return `
      <div class="task-row${hecha ? ' done' : ''}${t.id === this.tareaEnfoqueId && !hecha ? ' focused' : ''}">
        <button type="button" class="task-check prio-${t.prioridad}${hecha ? ' checked' : ''}${hecha && !puedeReabrir ? ' locked' : ''}"
          data-accion="toggle-tarea" data-id="${t.id}" aria-label="${hecha ? 'Reabrir' : 'Completar'} tarea: ${nombre}" title="${titulo}">${hecha ? icono('check', 13) : ''}</button>
        <div class="task-body">
          <div class="task-name">${nombre}</div>
          ${t.descripcion ? `<div class="task-desc">${escapeHtml(t.descripcion)}</div>` : ''}
          <div class="task-meta">${chips}${etiquetas}</div>
        </div>
        <div class="task-tools">${herramientas}</div>
      </div>`;
  }

  /** Completa o reabre una tarea y conecta la recompensa con ProgresoManager. */
  _alternarTarea(id) {
    const t = this.estado.tareas.find(x => x.id === id);
    if (!t) return;

    if (t.completada) {
      const r = t.reabrir();
      if (!r.ok) { this._toast(r.motivo); return; }
      const g = this.progreso.revertirGanancia(r.recompensa.xp, r.recompensa.sucres);
      this._toast(this._textoReversion(g, 'Tarea reabierta'));
    } else {
      // Si tenía un temporizador en marcha, se detiene y se guarda el tiempo que alcanzó a enfocarse
      const timer = this.timers.get(t.id);
      if (timer) {
        timer.pausar();
        const s = Math.floor(timer.transcurridoMs / 1000);
        if (s >= 1) t.sumarTiempo(s);
        this._descartarTimer(t.id);
      }
      const r = t.completar();
      if (!r.ok) { this._toast(r.motivo); return; }
      const g = this.progreso.registrarGanancia(r.recompensa.xp, r.recompensa.sucres);
      this._toast(this._textoGanancia(g));
    }
    this._guardar();
    this.renderTodo();
  }

  /** Crea o actualiza una tarea con los datos ya validados por el modal. */
  _aplicarTarea(datos, editId) {
    const { nombre, descripcion, etiquetas, prioridad, modoTiempo, timerMinutos } = datos;

    if (editId) {
      // Solo se editan tareas pendientes (así la recompensa que se revierte al reabrir siempre coincide)
      const t = this.estado.tareas.find(x => x.id === editId);
      if (t && !t.completada) {
        t.nombre = nombre;
        t.descripcion = descripcion;
        t.etiquetas = etiquetas;
        t.prioridad = prioridad;
        t.modoTiempo = modoTiempo;
        t.timerMinutos = timerMinutos;
        this._descartarTimer(t.id);   // el reloj se vuelve a crear con la duración nueva
      }
    } else {
      this.estado.tareas.push(new Tarea({
        nombre, descripcion, etiquetas, prioridad,
        modoTiempo, timerMinutos, fechaCreacion: hoyStr()
      }));
    }

    this._guardar();
    this.renderTodo();
  }

  // =====================================================================
  // VISTA BÓVEDA
  // =====================================================================
  renderBoveda() {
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
              aria-label="Eliminar ${escapeHtml(r.nombre)}" title="Eliminar recompensa">${icono('trash', 15)}</button>
          </div>`;
      }).join('')
      : '<div class="task-empty">Aún no tienes recompensas. Crea la primera: algo que quieras darte cuando lo merezcas.</div>';

    const canjes = p.historialCanjes.slice(-CANJES_VISIBLES).reverse();
    const historialHtml = canjes.length
      ? `<div class="history-list">${canjes.map(c => `
          <div class="history-row">
            <span>${escapeHtml(c.nombre)}</span>
            <span class="mono">${c.fecha ? this._fechaCorta(c.fecha.slice(0, 10)) + ' · ' : ''}−${c.costoSucres} Sucres</span>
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

  _crearRecompensa() {
    const r = this.progreso.agregarRecompensa(this.$('vaultNameInput').value, this.$('vaultCostInput').value);
    if (!r.ok) { this.$('vaultFormError').textContent = r.motivo; return; }
    // Se limpian los campos antes de repintar (renderBoveda conserva lo escrito)
    this.$('vaultNameInput').value = '';
    this.$('vaultCostInput').value = '';
    this._guardar();
    this.renderTodo();
    this._toast(`Recompensa creada: ${r.recompensa.nombre}`);
  }

  _canjear(id) {
    const r = this.progreso.canjearRecompensa(id);
    if (!r.ok) { this._toast(r.motivo); return; }
    this._guardar();
    this.renderTodo();
    this._toast(`Canjeaste: ${r.canje.nombre} · −${r.canje.costoSucres} Sucres`);
  }

  _borrarRecompensa(id) {
    if (this.progreso.eliminarRecompensa(id)) {
      this._guardar();
      this.renderTodo();
    }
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
  _descartarTimer(id) {
    const t = this.timers.get(id);
    if (t) { t.pausar(); this.timers.delete(id); }
  }

  /** Hábito o tarea cuyo panel de reloj está visible ahora mismo. */
  _actividadEnPantalla() {
    if (this.vista === 'bitacora') return this.habitoSeleccionado();
    if (this.vista === 'tareas') return this._tareaEnfoque();
    return null;
  }

  /** HTML de la etiqueta del panel según el modo y el estado del reloj. */
  _etiquetaTimer(actividad, t) {
    if (actividad.modoTiempo === 'cronometro') {
      return `${icono('stopwatch', 15)}<span>Cronómetro libre · tiempo invertido</span>`;
    }
    if (t.restanteMs === 0) {
      const que = actividad instanceof Tarea ? 'tarea completada' : 'hoy quedó marcado';
      return `${icono('check', 15)}<span>Sesión completada · ${que}</span>`;
    }
    return `${icono('hourglass', 15)}<span>Enfoque · ${actividad.timerMinutos} min</span>`;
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
  _htmlTimer(actividad) {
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
  _enlazarTimer(actividad) {
    if (!this.$('timerPanel')) return;   // esta actividad no tiene reloj
    const t = this._obtenerTimer(actividad);
    this.$('timerStart').addEventListener('click', () => {
      this._prepararAudio();   // el navegador solo permite sonido tras un clic: lo desbloqueamos aquí
      if (t.corriendo) t.pausar(); else t.iniciar();
    });
    this.$('timerReset').addEventListener('click', () => t.reiniciar());
    const guardar = this.$('timerSave');
    if (guardar) guardar.addEventListener('click', () => this._guardarCronometro(actividad));
  }

  /** Actualiza solo los números y botones (sin redibujar todo el panel). */
  _pintarTimer(id) {
    const a = this._actividadEnPantalla();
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
  }

  /**
   * Callback de la cuenta regresiva al llegar a 00:00: avisa con sonido, registra el tiempo,
   * completa el hábito (hoy) o la tarea y suma la ganancia en ProgresoManager.
   * Si hoy ya estaba completado, solo se registra el tiempo (no se paga dos veces).
   */
  _finTimer(id) {
    const actividad = this.estado.habitos.find(x => x.id === id) || this.estado.tareas.find(x => x.id === id);
    if (!actividad) return;
    this._sonarAviso();
    this._registrarSesion(actividad, actividad.timerMinutos * 60);

    const r = actividad.completar();
    if (r.ok) {
      const g = this.progreso.registrarGanancia(r.recompensa.xp, r.recompensa.sucres);
      this._toast(this._textoGanancia(g));
    }
    if (actividad instanceof Tarea) this.timers.delete(id);   // la tarea ya está hecha: el reloj no se reutiliza
    this._guardar();
    this.renderTodo();   // actualiza racha, rango, anillo del día, mapa de calor, contadores y saldo
  }

  /** Cronómetro libre: guarda el tiempo transcurrido, marca hoy (con recompensa) y reinicia el reloj. */
  _guardarCronometro(habito) {
    const t = this.timers.get(habito.id);
    if (!t) return;
    t.pausar();
    const segundos = Math.floor(t.transcurridoMs / 1000);
    if (segundos < 1) return;
    this._registrarSesion(habito, segundos);

    const r = habito.completar();
    if (r.ok) {
      const g = this.progreso.registrarGanancia(r.recompensa.xp, r.recompensa.sucres);
      this._toast(this._textoGanancia(g));
    }
    t.reiniciar();
    this._guardar();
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

  // =====================================================================
  // Modo privado (el modal del PIN vive en ModalManager)
  // =====================================================================
  /** El PIN fue correcto: entra al modo privado. */
  _entrarModoPrivado() {
    this.modo = 'private';
    this.vista = 'bitacora';   // el modo privado no tiene pestañas
    this.fraseIdx = Math.floor(Math.random() * FRASES.length);
    document.documentElement.setAttribute('data-mode', 'private');
    this.renderTodo();
  }
  _salirModoPrivado() {
    this.modo = 'normal';
    document.documentElement.removeAttribute('data-mode');
    this.renderTodo();
  }
  /** Opción del menú: entra (pidiendo el PIN) o sale del modo privado. */
  _alternarModoPrivado() {
    if (this.esPrivado) this._salirModoPrivado();
    else this.modales.abrirPin();
  }

  // =====================================================================
  // Perfil y respaldo (los modales viven en ModalManager)
  // =====================================================================
  /** Guarda el nombre y el estado del perfil. */
  _aplicarPerfil(perfil) {
    this.estado.perfil = perfil;
    this._guardar();
    this.renderSaludo();
  }

  /** Reemplaza todos los datos por los de un respaldo ya validado. */
  _restaurarEstado(nuevoEstado) {
    this.estado = nuevoEstado;
    [...this.timers.keys()].forEach(id => this._descartarTimer(id));   // los datos cambiaron: relojes limpios
    this.rangoPrevio.clear();
    this.tareaEnfoqueId = null;
    this._guardar();
    this.renderTodo();
  }

  // =====================================================================
  // Tema claro/oscuro (independiente del modo privado)
  // =====================================================================
  _temaActual() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }
  /** Marca como activo el botón Claro u Oscuro del menú. */
  _actualizarTemaUI() {
    const tema = this._temaActual();
    this.$('themeLight').classList.toggle('active', tema === 'light');
    this.$('themeDark').classList.toggle('active', tema === 'dark');
  }
  _iniciarTema() {
    // Si no hay un tema guardado, el predeterminado es OSCURO.
    const guardado = this.storage.cargarTema();
    const tema = guardado === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', tema);
    this._actualizarTemaUI();
  }
  _aplicarTema(tema) {
    document.documentElement.setAttribute('data-theme', tema);
    this.storage.guardarTema(tema);
    this._actualizarTemaUI();
  }

  // =====================================================================
  // Enlace de los eventos de la pantalla (se ejecuta una sola vez).
  // Los eventos de cada modal los enlaza ModalManager.enlazarEventos().
  // =====================================================================
  _enlazarEventos() {
    const on = (id, evento, fn) => this.$(id).addEventListener(evento, fn);

    this.modales.enlazarEventos();

    // --- Barra lateral y pestañas ---
    on('sidebarCollapseBtn', 'click', () => this._alternarSidebar());
    on('sidebarOpenBtn', 'click', () => this._alternarSidebar());
    on('sidebarScrim', 'click', () => this._fijarSidebar('collapsed', false));
    on('sidebarNav', 'click', (e) => {
      const tab = e.target.closest('[data-vista]');
      if (tab) this._cambiarVista(tab.dataset.vista);
    });

    // --- Menú del perfil ---
    on('profileTrigger', 'click', () => this._alternarMenuPerfil());
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.profile-wrap')) this._alternarMenuPerfil(false);   // clic fuera cierra el menú
    });
    on('menuProfile', 'click', () => { this._alternarMenuPerfil(false); this.modales.abrirPerfil(); });
    on('menuExport', 'click', () => { this._alternarMenuPerfil(false); this.modales.abrirExportar(); });
    on('menuImport', 'click', () => { this._alternarMenuPerfil(false); this.modales.abrirImportar(); });
    on('themeLight', 'click', () => this._aplicarTema('light'));
    on('themeDark', 'click', () => this._aplicarTema('dark'));
    on('menuPrivate', 'click', () => { this._alternarMenuPerfil(false); this._alternarModoPrivado(); });
    on('menuChangelog', 'click', () => { this._alternarMenuPerfil(false); this.modales.abrirChangelog(); });

    // Escape: cierra el menú y, si no hay menú, el último modal abierto
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!this.$('profileMenu').hidden) { this._alternarMenuPerfil(false); return; }
      this.modales.cerrarUltimo();
    });

    // --- Saludo: cambiar frase (solo modo privado) ---
    on('greetSub', 'click', () => {
      if (!this.esPrivado) return;
      this.fraseIdx = (this.fraseIdx + 1) % FRASES.length;
      this.renderSaludo();
    });

    // --- Modo privado: salir y apoyo rápido ---
    on('lockBtn', 'click', () => this._salirModoPrivado());
    on('supportBtn', 'click', () => this.modales.abrirApoyo());

    // --- Botón principal (+): hábito, tarea o recompensa según la pestaña ---
    on('addBtn', 'click', () => this._accionCrear());

    // --- Vista Tareas (el contenido se repinta, por eso se usa un solo listener en el contenedor) ---
    this.$('tasksView').addEventListener('click', (e) => {
      const el = e.target.closest('[data-accion]');
      if (!el) return;
      const id = el.dataset.id;
      switch (el.dataset.accion) {
        case 'toggle-tarea': this._alternarTarea(id); break;
        case 'enfocar':
          this.tareaEnfoqueId = this.tareaEnfoqueId === id ? null : id;   // clic otra vez = dejar de enfocar
          this.renderTareas();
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
          this.renderTareas();
          break;
      }
    });

    // --- Vista Bóveda ---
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
