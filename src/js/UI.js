// js/UI.js
// Orquestador de la interfaz: crea el ModalManager, el TimerPanel y las 3 vistas (inyectándoles icono y lo
// que necesitan), y se queda con la barra lateral, el cambio de pestañas, el saludo, el menú del perfil,
// el tema, los avisos (toast) y el cambio de día a medianoche.
//   - Vistas:   ui/BitacoraView.js · ui/TareasView.js · ui/BovedaView.js
//   - Reloj:    ui/TimerPanel.js      - Modales: ui/ModalManager.js      - Iconos: ui/Icons.js
// No guarda datos por sí misma: le pide al storage (inyectado desde main.js) que lo haga.
// v2.1: la economía (XP, niveles, Sucres) vive en ProgresoManager.

import { Habito, hoyStr } from './Habito.js';
import { Tarea } from './Tarea.js';
import { icono } from './ui/Icons.js';
import { ModalManager } from './ui/ModalManager.js';
import { TimerPanel } from './ui/TimerPanel.js';
import { BitacoraView } from './ui/BitacoraView.js';
import { TareasView } from './ui/TareasView.js';
import { BovedaView } from './ui/BovedaView.js';
import { escapeHtml, MESES_COMPLETOS } from './ui/Utils.js';

// =====================================================================
// Constantes
// =====================================================================
const VERSION_APP = '2.3.0';
const PALETA = ['#5D9C8C', '#D9A441', '#C1573F', '#7B8FC9', '#B06BA8', '#6FA85D', '#D48A3E'];
const CIRC_ANILLO = 2 * Math.PI * 16;
const ANCHO_MOVIL = 760;                    // px: por debajo, la barra lateral es un panel superpuesto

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
        desbloqueado: () => this.desbloqueado,
        avisar: (texto) => this._toast(texto),
        alGuardarHabito: (datos, editId) => this._aplicarHabito(datos, editId),
        alGuardarTarea: (datos, editId) => this._aplicarTarea(datos, editId),
        alEliminar: (id, tipo) => this._eliminarItem(id, tipo),
        alAlternarHoy: (habito) => this.bitacora.alternarHoy(habito),
        alGuardarNota: (habito, fecha, texto) => this._guardarNotaDia(habito, fecha, texto),
        alGuardarPerfil: (perfil) => this._aplicarPerfil(perfil),
        alEntrarModoPrivado: () => this._entrarModoPrivado(),
        alRestaurar: (nuevoEstado) => this._restaurarEstado(nuevoEstado)
      }
    });

    // --- Reloj y vistas ---
    // Todo lo que necesitan les llega por inyección (funciones, no copias: el estado se reemplaza al importar).
    const base = {
      icono,                                  // iconos SVG (js/ui/Icons.js)
      getEstado: () => this.estado,
      getProgreso: () => this.progreso,
      esPrivado: () => this.esPrivado,
      guardar: () => this._guardar(),
      renderTodo: () => this.renderTodo(),
      toast: (texto) => this._toast(texto)
    };
    this.timerPanel = new TimerPanel({ ...base, getActividadEnPantalla: () => this._actividadEnPantalla() });
    this.bitacora = new BitacoraView({
      ...base, modales: this.modales, timerPanel: this.timerPanel,
      getLista: () => this.lista, esDesbloqueado: () => this.desbloqueado
    });
    this.tareas = new TareasView({ ...base, modales: this.modales, timerPanel: this.timerPanel });
    this.boveda = new BovedaView(base);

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
    this._cerrarDias();
    this._iniciarAutoBloqueo();
    this.renderTodo();
    // Cada minuto: si cambió el día, se repinta todo (así "Hoy" es siempre el día correcto)
    setInterval(() => {
      if (hoyStr() !== this.fechaRender) { this._cerrarDias(); this.renderTodo(); }
      else this.renderSaludo();
    }, 60000);
  }

  renderTodo() {
    this.fechaRender = hoyStr();
    this.renderSaludo();
    this.renderVista();
    this._actualizarMenu();
    this._actualizarNav();
  }

  /** Hábito o tarea cuyo panel de reloj está visible ahora mismo (lo consulta el TimerPanel). */
  _actividadEnPantalla() {
    if (this.vista === 'bitacora') return this.bitacora.actividadEnfocada();
    if (this.vista === 'tareas') return this.tareas.actividadEnfocada();
    return null;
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
    if (v === 'bitacora') this.bitacora.render();
    else if (v === 'tareas') this.tareas.render();
    else this.boveda.render();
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
  get esPrivado() { return false; }   // ya no hay "modo privado": es un filtro
  get progreso() { return this.estado.progreso; }
  get lista() { return this.desbloqueado ? [...this.estado.habitos, ...this.estado.adicciones] : this.estado.habitos; }
  _cerrarDias() {
    const congelados = this.progreso.revisarDias();
    this._guardar();
    if (congelados.length) this._toast(`Un Escudo de Hielo protegió tu racha (${congelados.length} día/s)`);
  }
  get seleccionadoId() { return this.esPrivado ? this.estado.seleccionadoAdiccion : this.estado.seleccionado; }
  set seleccionadoId(id) {
    if (this.esPrivado) this.estado.seleccionadoAdiccion = id;
    else this.estado.seleccionado = id;
  }
  habitoSeleccionado() { return this.lista.find(h => h.id === this.seleccionadoId) || null; }
  $(id) { return document.getElementById(id); }
  _guardar() { this.storage.guardar(this.estado); }
  _esMovil() { return window.matchMedia(`(max-width: ${ANCHO_MOVIL}px)`).matches; }

  // =====================================================================
  // Aviso flotante (toast)
  // =====================================================================
  _toast(texto) {
    const el = this.$('toast');
    el.textContent = texto;
    el.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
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
    this.$('navVaultBalance').textContent = `${this.progreso.chispas} pts`;
    this.$('addBtn').hidden = this.vista === 'boveda';

    // El botón principal cambia según la pestaña
    const etiquetas = { bitacora: 'Añadir hábito', tareas: 'Nueva tarea', boveda: 'Nueva recompensa' };
    this.$('addBtnLabel').textContent = privado ? 'Añadir adicción' : etiquetas[this.vista];

    // La lista de hábitos de la barra lateral solo tiene sentido en la Bitácora
    this.$('listHead').hidden = true;
    this.$('habitList').hidden = true;
  }

  /** Botón principal "+": crea hábito, tarea o enfoca el formulario de recompensas. */
  _accionCrear() {
    if (this.esPrivado || this.vista === 'bitacora') {
      this.modales.abrirHabito();
    } else if (this.vista === 'tareas') {
      this.modales.abrirTarea();
    } else {
      if (this._esMovil()) this._fijarSidebar('collapsed', false);
      this.boveda.enfocarFormulario();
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
    this.$('menuChangelog').textContent = `v${VERSION_APP} · Registro de cambios`;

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
      sub.textContent = 'Tu progreso acumulado y escudos de protección.';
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
  // Cambios que piden los modales (los formularios viven en ModalManager)
  // =====================================================================

  /** Crea o actualiza un hábito con los datos ya validados por el modal. */
  _aplicarHabito(datos, editId) {
    const { nombre, emoji, descripcion, etiquetas, modoTiempo, timerMinutos, puntos, privado } = datos;

    if (editId) {
      // --- Edición: no se tocan completions, notas ni tiempos registrados ---
      const h = this.lista.find(x => x.id === editId);
      if (h) {
        h.nombre = nombre;
        h.emoji = emoji;
        h.puntos = puntos;
        h.descripcion = descripcion;
        h.etiquetas = etiquetas;
        h.modoTiempo = modoTiempo;
        h.timerMinutos = timerMinutos;
        this.timerPanel.descartar(h.id);   // el reloj se vuelve a crear con el modo/duración nuevos
      }
    } else {
      // --- Creación ---
      const nuevo = new Habito({
        nombre, emoji, descripcion, etiquetas, modoTiempo, timerMinutos, puntos,
        color: PALETA[this.lista.length % PALETA.length],
        fechaCreacion: hoyStr()
      });
      (privado ? this.estado.adicciones : this.estado.habitos).push(nuevo);
    }

    this._guardar();
    this.renderTodo();
  }

  /** Elimina un hábito, adicción o tarea (el modal ya pidió la confirmación). */
  _eliminarItem(id, tipo) {
    this.timerPanel.descartar(id);   // detiene su reloj si estaba corriendo
    if (tipo === 'tarea') {
      this.estado.tareas = this.estado.tareas.filter(t => t.id !== id);
      this.tareas.olvidar(id);
    } else {
      this.bitacora.olvidar(id);
      this.estado.habitos = this.estado.habitos.filter(h => h.id !== id);
      this.estado.adicciones = this.estado.adicciones.filter(h => h.id !== id);
    }
    this.progreso.revertir(id);   // quita solo lo que dio HOY
    this._guardar();
    this.renderTodo();
  }

  /** Guarda la nota de un día (el modal del día ya la validó) y repinta el panel. */
  _guardarNotaDia(habito, fecha, texto) {
    habito.guardarNota(fecha, texto);
    this._guardar();
    this.bitacora.render();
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
        this.timerPanel.descartar(t.id);   // el reloj se vuelve a crear con la duración nueva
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
  // Modo privado (el modal del PIN vive en ModalManager)
  // =====================================================================
  /** El PIN fue correcto: entra al modo privado. */
  _entrarModoPrivado() { this.desbloqueado = true; this._reiniciarInactividad(); this.renderTodo(); }
  _salirModoPrivado() {
    if (!this.desbloqueado) return;
    clearTimeout(this._inactividad);
    // Cierra ventanas abiertas y borra los textos que pudieran quedar en ellas
    document.querySelectorAll('.modal-backdrop:not([hidden])').forEach(m => m.click());
    ['habitNameInput', 'habitDescInput', 'habitTagsInput', 'dayNoteInput', 'exportTextarea'].forEach(id => { this.$(id).value = ''; });
    this.$('modalText').textContent = '';
    this.desbloqueado = false;
    this.bitacora.reiniciar();
    this.renderTodo();
  }
  _reiniciarInactividad() {
    clearTimeout(this._inactividad);
    if (this.desbloqueado) this._inactividad = setTimeout(() => this._salirModoPrivado(), 90000);
  }
  _iniciarAutoBloqueo() {
    ['pointerdown', 'pointermove', 'keydown', 'wheel'].forEach(ev =>
      document.addEventListener(ev, () => this._reiniciarInactividad(), { passive: true }));
    window.addEventListener('blur', () => this._salirModoPrivado());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this._salirModoPrivado(); });
  }
  _alternarModoPrivado() {
    if (this.desbloqueado) this._salirModoPrivado();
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
    this.timerPanel.descartarTodos();   // los datos cambiaron: relojes limpios
    this.bitacora.reiniciar();
    this.tareas.reiniciar();
    this._cerrarDias();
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
    on('menuExport', 'click', () => { this._alternarMenuPerfil(false); 
      // El respaldo incluye los privados en texto plano: exige desbloquear antes
      if (this.estado.adicciones.length && !this.desbloqueado) this._toast('Desbloquea Privados para exportar');
      else this.modales.abrirExportar();
    });
    on('menuImport', 'click', () => { this._alternarMenuPerfil(false); this.modales.abrirImportar(); });
    on('themeLight', 'click', () => this._aplicarTema('light'));
    on('themeDark', 'click', () => this._aplicarTema('dark'));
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
    on('lockBtn', 'click', () => this._alternarModoPrivado());
    on('supportBtn', 'click', () => this.modales.abrirApoyo());

    // --- Botón principal (+): hábito, tarea o recompensa según la pestaña ---
    on('addBtn', 'click', () => this._accionCrear());

    // --- Vistas: Tareas y Bóveda enlazan sus propios eventos ---
    this.tareas.enlazarEventos();
    this.boveda.enlazarEventos();
  }
}
