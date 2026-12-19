// js/ui/ModalManager.js
// Gestiona TODOS los modales de la app: abrirlos, cerrarlos, rellenar sus campos,
// validar sus formularios y enlazar sus eventos (clic en el fondo, Enter, botones...).
//
// NO cambia los datos por sí mismo. Cuando hay algo que guardar (un hábito, una tarea, una nota,
// el perfil, un respaldo...) llama a un callback de "acciones" que le entrega UI.js, y es UI.js
// quien modifica el estado, guarda y repinta. Así este módulo no conoce a UI ni a ProgresoManager.
//
// Modales que maneja:
//   crear/editar hábito · crear/editar tarea · confirmar eliminar · detalle del día (nota) ·
//   PIN (modo privado) · perfil · registro de cambios · exportar/importar respaldo · apoyo rápido

import { Habito } from '../Habito.js';
import { icono } from './Icons.js';
import { escapeHtml, escapeRegExp, MESES_COMPLETOS } from './Utils.js';

// =====================================================================
// Constantes (solo las usan los modales)
// =====================================================================
const TECLAS = { ArrowUp: 'N', ArrowLeft: 'O', ArrowDown: 'S', ArrowRight: 'E' };
const PASOS = { entrar: 'Introduce la secuencia', actual: 'Secuencia actual', nueva: 'Nueva secuencia (4 a 12)', repetir: 'Repítela' };
const MINUTOS_RAPIDOS = [15, 25, 45, 60];   // chips de la cuenta regresiva
const MINUTOS_MAX = 600;
const MINUTOS_POR_DEFECTO = 25;
const MAX_ETIQUETAS = 8;
const MAX_LARGO_ETIQUETA = 20;

/** Historial de versiones que se muestra en el modal "Registro de cambios". */
const CHANGELOG = [
  {
    version: 'v2.3.0', titulo: 'App nativa',
    cambios: [
      'Bitácora ya es una aplicación nativa de escritorio (Tauri), sin depender del navegador.',
      'Disponible como Flatpak: se instala con su propio ícono y funciona en cualquier distro de Linux.',
      'Fuentes incluidas dentro de la app (licencia SIL OFL): ya no se descargan de internet.',
      'Licencia declarada como GPL-3.0-or-later.',
      'Estructura del proyecto: la app web vive en src/, y el empaquetado en src-tauri/ y flatpak/.'
    ]
  },
  {
    version: 'v2.2.0', titulo: 'Menos es más',
    cambios: [
      'Mapa Global: un solo mapa de calor para todo el año y hábitos en lista compacta.',
      'Puntos en lugar de XP, niveles y Sucres, con un mínimo diario para la racha.',
      'Hoguera: cada 100 pts completas un ciclo y ves tu llama del día.',
      'Escudos de Hielo: hasta 2, protegen la racha automáticamente.',
      'Privados: un candado muestra u oculta esos hábitos en la misma lista.',
      'Desbloqueo con secuencia de direcciones y auto-bloqueo.'
    ]
  },
  {
    version: 'v2.1.0', titulo: 'Progresión, Tareas y Bóveda',
    cambios: [
      'Sistema de progresión: XP, niveles y la moneda "Sucre". Hábito: +15 XP y +15 Sucres; tarea: +10 y +10 (+20 y +20 si es prioridad alta).',
      'Candado estricto de fechas: solo se puede marcar o desmarcar el día de hoy. Las notas se pueden escribir en cualquier día (clic derecho).',
      'Pestañas Bitácora, Tareas y Bóveda en la barra lateral, con contador de pendientes y saldo de Sucres.',
      'Tareas puntuales con prioridad, etiquetas y temporizador de enfoque opcional; se completan solas al llegar a 00:00.',
      'Bóveda: crea tus propias recompensas, canjéalas con Sucres y revisa tu historial de canjes.',
      'Nivel, barra de XP y saldo visibles en el menú del perfil.',
      'Si desmarcas hoy (o reabres una tarea de hoy) se revierte la ganancia, así no se puede farmear.',
      'Arquitectura: herencia (Actividad → Habito y Tarea) y nuevo ProgresoManager.'
    ]
  },
  {
    version: 'v2.0.0', titulo: 'Rediseño estilo Todoist',
    cambios: [
      'Barra lateral colapsable con menú de perfil, lista de hábitos y botón "Añadir hábito".',
      'Pantalla de inicio (splash) con el icono de la libreta.',
      'Modal de creación y edición: descripción, etiquetas rápidas y modo de seguimiento de tiempo.',
      'Cronómetro libre para medir el tiempo invertido en cada día.',
      'Barra de progreso hacia el siguiente rango, con animación al subir de nivel.',
      'Iconos SVG de trazo fino en lugar de emojis en todos los controles.',
      'Corrección: el tema oscuro ahora se aplica desde el primer arranque.'
    ]
  },
  {
    version: 'v1.4.0', titulo: 'Temporizador de enfoque',
    cambios: [
      'Cuenta regresiva opcional por hábito; al llegar a 00:00 marca el día y suena un acorde.',
      'Se puede editar o quitar sin perder la racha ni el historial.'
    ]
  },
  {
    version: 'v1.3.0', titulo: 'Arquitectura modular',
    cambios: [
      'Código reorganizado en clases con ES Modules (Habito, StorageManager, UI, Timer).',
      'Ejecución como app de escritorio en Fedora con servidor local y ventana dedicada.'
    ]
  },
  {
    version: 'v1.2.0', titulo: 'Perfil y respaldo',
    cambios: [
      'Perfil con nombre y estado personalizado, en estética Discord Dark.',
      'Exportar e importar respaldo como texto JSON.',
      'Rangos tácticos según la racha actual (Inicio → Maestría).'
    ]
  },
  {
    version: 'v1.1.0', titulo: 'Modo privado',
    cambios: [
      'Apartado reservado con PIN, con su propio registro y paleta.',
      'Notas por día y apoyo rápido ante un impulso.'
    ]
  },
  {
    version: 'v1.0.0', titulo: 'Primera versión',
    cambios: [
      'Mapa de calor anual, rachas y estadísticas por hábito.',
      'Tema claro y oscuro, y guardado automático en el navegador.'
    ]
  }
];


export class ModalManager {
  /**
   * @param {object}   deps
   * @param {object}   deps.storage                 StorageManager (para exportar / importar el respaldo).
   * @param {Function} deps.getEstado               () => estado vivo. Es una función porque el estado
   *                                                se reemplaza por completo al importar un respaldo.
   * @param {Function} deps.getLista                () => lista activa (hábitos o adicciones según el modo).
   * @param {Function} deps.esPrivado               () => true si está activo el modo privado.
   * @param {Function} deps.getHabitoSeleccionado   () => hábito seleccionado (o null).
   * @param {object}   deps.acciones                Callbacks que UI.js implementa (los datos se cambian allá):
   *   - cerrarMenuPerfil()                         cierra el menú flotante del perfil
   *   - alGuardarHabito(datos, editId)             datos = { nombre, emoji, descripcion, etiquetas, modoTiempo, timerMinutos }
   *   - alGuardarTarea(datos, editId)              datos = { nombre, descripcion, etiquetas, prioridad, modoTiempo, timerMinutos }
   *   - alEliminar(id, tipo)                       tipo = 'habito' | 'tarea'
   *   - alAlternarHoy(habito)                      marca/desmarca HOY (con su recompensa)
   *   - alGuardarNota(habito, fecha, texto)
   *   - alGuardarPerfil({ nombre, estado })
   *   - alEntrarModoPrivado()                      el PIN fue correcto
   *   - alRestaurar(nuevoEstado)                   se importó un respaldo válido
   */
  constructor({ storage, getEstado, getLista, esPrivado, getHabitoSeleccionado, acciones }) {
    this.storage = storage;
    this._getEstado = getEstado;
    this._getLista = getLista;
    this._esPrivado = esPrivado;
    this._getHabitoSeleccionado = getHabitoSeleccionado;
    this.acciones = acciones;

    // --- Modal de crear / editar hábito ---
    this.habitoEditId = null;  // null = creando uno nuevo
    this.modoNuevo = 'check';  // 'check' | 'cuenta' | 'cronometro'
    this.minutosNuevo = MINUTOS_POR_DEFECTO;

    // --- Modal de crear / editar tarea ---
    this.tareaEditId = null;
    this.prioNueva = 'media';
    this.modoTarea = 'check';  // 'check' | 'cuenta'
    this.minutosTarea = MINUTOS_POR_DEFECTO;

    // --- Modal de eliminar ---
    this.borrarId = null;         // hábito o tarea pendiente de eliminar
    this.borrarTipo = 'habito';   // 'habito' | 'tarea'

    // --- Modal de detalle del día ---
    this.diaCtx = { id: null, fecha: null };  // día abierto en el modal
  }

  // ---------- Acceso de solo lectura a lo que vive en UI.js ----------
  get estado() { return this._getEstado(); }
  get lista() { return this._getLista(); }
  get esPrivado() { return this._esPrivado(); }
  habitoSeleccionado() { return this._getHabitoSeleccionado(); }
  $(id) { return document.getElementById(id); }

  /** Cierra el último modal que esté abierto (lo usa la tecla Escape). Devuelve true si cerró alguno. */
  cerrarUltimo() {
    const abiertos = [...document.querySelectorAll('.modal-backdrop:not([hidden])')];
    if (!abiertos.length) return false;
    abiertos[abiertos.length - 1].click();   // el clic en el fondo ejecuta su cierre
    return true;
  }

  // =====================================================================
  // Modal: crear / editar hábito
  // =====================================================================
  abrirHabito(habito = null) {
    this.acciones.cerrarMenuPerfil();
    this.habitoEditId = habito ? habito.id : null;
    const privado = this.esPrivado;

    this.$('habitModalTitle').textContent = habito
      ? (privado ? 'Editar registro' : 'Editar hábito')
      : (privado ? 'Nueva adicción' : 'Nuevo hábito');
    this.$('habitSave').textContent = habito ? 'Guardar cambios' : (privado ? 'Crear registro' : 'Crear hábito');
    this.$('habitNameInput').placeholder = privado ? 'Ej. Pornografía' : 'Ej. Rutina de ejercicio';

    // Campos de texto
    this.$('habitNameInput').value = habito ? ((habito.emoji ? habito.emoji + ' ' : '') + habito.nombre) : '';
    this.$('habitDescInput').value = habito ? habito.descripcion : '';
    this.$('habitTagsInput').value = habito ? habito.etiquetas.join(', ') : '';
    this.$('habitFormError').textContent = '';

    // El seguimiento de tiempo solo existe en modo normal
    this.$('habitModeSection').hidden = false;
    this.$('habitPuntos').value = habito ? habito.puntos : 10;
    this.$('habitPrivado').checked = false;
    this.$('habitPrivadoRow').hidden = !!habito || !this.acciones.desbloqueado();
    const minutos = habito && habito.timerMinutos > 0 ? habito.timerMinutos : MINUTOS_POR_DEFECTO;
    this._elegirMinutos(minutos);
    this.$('habitCustomMin').value = MINUTOS_RAPIDOS.includes(minutos) ? '' : minutos;
    this._elegirModo(habito && !privado ? habito.modoTiempo : 'check');

    this.$('habitModalBackdrop').hidden = false;
    setTimeout(() => this.$('habitNameInput').focus(), 50);
  }

  cerrarHabito() {
    this.$('habitModalBackdrop').hidden = true;
    this.habitoEditId = null;
  }

  /** Selecciona uno de los 3 modos de tiempo y muestra/oculta la duración de la cuenta regresiva. */
  _elegirModo(modo) {
    this.modoNuevo = modo;
    this.$('modeGrid').querySelectorAll('.mode-card').forEach(c => {
      c.setAttribute('aria-checked', String(c.dataset.modo === modo));
    });
    this.$('countdownBox').hidden = modo !== 'cuenta';
  }

  /** Marca el chip de minutos que coincide y (si no viene del campo "otro") limpia ese campo. */
  _pintarChips(idChips, idInput, minutos, desdeInput) {
    this.$(idChips).querySelectorAll('.timer-chip').forEach(c => {
      c.classList.toggle('active', Number(c.dataset.min) === minutos);
    });
    if (!desdeInput) this.$(idInput).value = '';
  }

  /** Guarda los minutos elegidos para el hábito y marca el chip correspondiente. */
  _elegirMinutos(min, desdeInput = false) {
    this.minutosNuevo = Math.min(MINUTOS_MAX, Math.max(0, min || 0));
    this._pintarChips('habitChips', 'habitCustomMin', this.minutosNuevo, desdeInput);
  }

  /** Separa un emoji inicial del nombre ("💧 Tomar agua" -> emoji "💧", nombre "Tomar agua"). */
  _separarEmoji(textoCrudo) {
    const texto = textoCrudo.trim();
    const m = texto.match(/^(\p{Extended_Pictographic}\uFE0F?)\s*(.*)$/u);
    if (m && m[2]) return { emoji: m[1], nombre: m[2] };
    return { emoji: '', nombre: texto };
  }

  /** "Casa, Gym; #Caminata" -> ['Casa', 'Gym', 'Caminata'] (sin repetidas, con límites). */
  _parsearEtiquetas(texto) {
    const vistas = new Set();
    const resultado = [];
    texto.split(/[,;]/).forEach(parte => {
      const limpia = parte.trim().replace(/^#+/, '').replace(/\s+/g, ' ').slice(0, MAX_LARGO_ETIQUETA).trim();
      const clave = limpia.toLowerCase();
      if (limpia && !vistas.has(clave) && resultado.length < MAX_ETIQUETAS) {
        vistas.add(clave);
        resultado.push(limpia);
      }
    });
    return resultado;
  }

  /** Valida el formulario y se lo entrega a UI.js (alGuardarHabito crea o actualiza el hábito). */
  _guardarHabito() {
    const error = (msg) => { this.$('habitFormError').textContent = msg; };
    const crudo = this.$('habitNameInput').value.trim();
    if (!crudo) { error('Escribe un nombre para continuar.'); this.$('habitNameInput').focus(); return; }

    const { emoji, nombre } = this._separarEmoji(crudo);
    const descripcion = this.$('habitDescInput').value.trim();
    const etiquetas = this._parsearEtiquetas(this.$('habitTagsInput').value);
    const modoTiempo = this.esPrivado ? 'check' : this.modoNuevo;
    if (modoTiempo === 'cuenta' && this.minutosNuevo < 1) {
      error('Elige cuántos minutos dura el enfoque.');
      return;
    }
    const timerMinutos = modoTiempo === 'cuenta' ? this.minutosNuevo : 0;

    const editId = this.habitoEditId;
    this.cerrarHabito();
    this.acciones.alGuardarHabito({
      nombre, emoji, descripcion, etiquetas, modoTiempo, timerMinutos,
      puntos: Number(this.$('habitPuntos').value), privado: this.$('habitPrivado').checked
    }, editId);
  }

  // =====================================================================
  // Modal: crear / editar tarea
  // =====================================================================
  abrirTarea(tarea = null) {
    this.acciones.cerrarMenuPerfil();
    this.tareaEditId = tarea ? tarea.id : null;
    this.$('taskModalTitle').textContent = tarea ? 'Editar tarea' : 'Nueva tarea';
    this.$('taskSave').textContent = tarea ? 'Guardar cambios' : 'Crear tarea';
    this.$('taskNameInput').value = tarea ? tarea.nombre : '';
    this.$('taskDescInput').value = tarea ? tarea.descripcion : '';
    this.$('taskTagsInput').value = tarea ? tarea.etiquetas.join(', ') : '';
    this.$('taskFormError').textContent = '';

    this._elegirPrioridad(tarea ? tarea.prioridad : 'media');
    const minutos = tarea && tarea.timerMinutos > 0 ? tarea.timerMinutos : MINUTOS_POR_DEFECTO;
    this._elegirMinutosTarea(minutos);
    this.$('taskCustomMin').value = MINUTOS_RAPIDOS.includes(minutos) ? '' : minutos;
    this._elegirModoTarea(tarea && tarea.modoTiempo === 'cuenta' ? 'cuenta' : 'check');

    this.$('taskModalBackdrop').hidden = false;
    setTimeout(() => this.$('taskNameInput').focus(), 50);
  }

  cerrarTarea() {
    this.$('taskModalBackdrop').hidden = true;
    this.tareaEditId = null;
  }

  _elegirPrioridad(prio) {
    this.prioNueva = prio;
    this.$('prioGrid').querySelectorAll('.prio-card').forEach(c => {
      c.setAttribute('aria-checked', String(c.dataset.prio === prio));
    });
  }

  _elegirModoTarea(modo) {
    this.modoTarea = modo;
    this.$('taskModeGrid').querySelectorAll('.mode-card').forEach(c => {
      c.setAttribute('aria-checked', String(c.dataset.modo === modo));
    });
    this.$('taskCountdownBox').hidden = modo !== 'cuenta';
  }

  _elegirMinutosTarea(min, desdeInput = false) {
    this.minutosTarea = Math.min(MINUTOS_MAX, Math.max(0, min || 0));
    this._pintarChips('taskChips', 'taskCustomMin', this.minutosTarea, desdeInput);
  }

  /** Valida el formulario y se lo entrega a UI.js (alGuardarTarea crea o actualiza la tarea). */
  _guardarTarea() {
    const error = (msg) => { this.$('taskFormError').textContent = msg; };
    const nombre = this.$('taskNameInput').value.trim();
    if (!nombre) { error('Escribe un nombre para continuar.'); this.$('taskNameInput').focus(); return; }

    const descripcion = this.$('taskDescInput').value.trim();
    const etiquetas = this._parsearEtiquetas(this.$('taskTagsInput').value);
    const modoTiempo = this.modoTarea;
    if (modoTiempo === 'cuenta' && this.minutosTarea < 1) {
      error('Elige cuántos minutos dura el enfoque.');
      return;
    }
    const timerMinutos = modoTiempo === 'cuenta' ? this.minutosTarea : 0;

    const editId = this.tareaEditId;
    const prioridad = this.prioNueva;
    this.cerrarTarea();
    this.acciones.alGuardarTarea({ nombre, descripcion, etiquetas, prioridad, modoTiempo, timerMinutos }, editId);
  }

  // =====================================================================
  // Modal: eliminar (hábito, adicción o tarea)
  // =====================================================================
  abrirEliminar(item, tipo = 'habito') {
    this.borrarId = item.id;
    this.borrarTipo = tipo;
    this.$('modalText').textContent = tipo === 'tarea'
      ? `¿Estás seguro de eliminar la tarea "${item.nombre}"?`
      : `¿Estás seguro de eliminar "${item.nombre}"? Se perderá su historial.`;
    this.$('modalBackdrop').hidden = false;
  }

  cerrarEliminar() {
    this.borrarId = null;
    this.borrarTipo = 'habito';
    this.$('modalBackdrop').hidden = true;
  }

  _confirmarEliminar() {
    if (!this.borrarId) return;
    const id = this.borrarId;
    const tipo = this.borrarTipo;
    this.cerrarEliminar();
    this.acciones.alEliminar(id, tipo);
  }

  // =====================================================================
  // Modal: detalle del día (check + etiquetas rápidas + nota)
  // =====================================================================
  abrirDia(habito, fecha) {
    this.diaCtx = { id: habito.id, fecha };
    const d = new Date(fecha + 'T00:00:00');
    this.$('dayModalDate').textContent = `${d.getDate()} de ${MESES_COMPLETOS[d.getMonth()]} de ${d.getFullYear()}`;
    this._actualizarBotonDia(habito, fecha);
    this.$('dayNoteInput').value = habito.obtenerNota(fecha);
    this.$('dayNoteHint').textContent = this.esPrivado
      ? 'Nota (detonantes, victorias o pensamientos — opcional)'
      : 'Nota del día (opcional)';

    // Tiempo invertido ese día (si hay)
    const segundos = habito.obtenerTiempo(fecha);
    const info = this.$('dayTimeInfo');
    info.hidden = segundos <= 0;
    info.textContent = segundos > 0 ? `Tiempo registrado: ${Habito.formatearDuracion(segundos)}` : '';

    // Etiquetas rápidas del hábito: un clic las añade o quita de la nota
    this.$('dayTags').innerHTML = habito.etiquetas
      .map(t => `<button type="button" class="tag-chip" data-tag="${escapeHtml(t)}">#${escapeHtml(t)}</button>`)
      .join('');
    this._pintarEtiquetasDia();

    this.$('dayBackdrop').hidden = false;
  }

  /** El botón del día solo funciona para HOY (candado estricto); en otros días queda deshabilitado. */
  _actualizarBotonDia(habito, fecha) {
    const btn = this.$('dayToggleBtn');
    const hecho = habito.estaCompletado(fecha);
    const puede = habito.puedeMarcarFecha(fecha);
    const r = habito.calcularRecompensa();
    btn.disabled = !puede;
    if (puede) {
      btn.innerHTML = hecho
        ? `${icono('check', 16)}<span>Completado · toca para desmarcar</span>`
        : `<span>Marcar como completado</span><span class="btn-reward">+${r.puntos} pts</span>`;
    } else {
      btn.innerHTML = hecho
        ? `${icono('check', 16)}<span>Completado</span>`
        : '<span>Solo se puede marcar el día de hoy</span>';
    }
    btn.classList.toggle('on', hecho);
  }

  cerrarDia() {
    this.$('dayBackdrop').hidden = true;
    this.diaCtx = { id: null, fecha: null };
  }

  _habitoDelDia() {
    return this.lista.find(h => h.id === this.diaCtx.id) || null;
  }

  /** Expresión que busca "#Etiqueta" como palabra completa dentro de la nota. */
  _regexEtiqueta(tag) {
    return new RegExp('(^|\\s)#' + escapeRegExp(tag) + '(?=\\s|$)', 'i');
  }

  /** Marca como activas las etiquetas que ya aparecen en el texto de la nota. */
  _pintarEtiquetasDia() {
    const texto = this.$('dayNoteInput').value;
    this.$('dayTags').querySelectorAll('.tag-chip').forEach(chip => {
      chip.classList.toggle('active', this._regexEtiqueta(chip.dataset.tag).test(texto));
    });
  }

  /** Añade "#Etiqueta" a la nota o la quita si ya estaba. */
  _alternarEtiquetaNota(tag) {
    const ta = this.$('dayNoteInput');
    const re = this._regexEtiqueta(tag);
    if (re.test(ta.value)) {
      ta.value = ta.value.replace(re, '$1').replace(/ {2,}/g, ' ').trim();
    } else {
      const base = ta.value.trim();
      ta.value = ((base ? base + ' ' : '') + '#' + tag).slice(0, 300);
    }
    this._pintarEtiquetasDia();
  }

  // =====================================================================
  // Modal: PIN (modo privado)
  // =====================================================================
  abrirPin(cambiar = false) {
    this.cambiando = cambiar;
    this._paso(!this.storage.haySecuencia() ? 'nueva' : (cambiar ? 'actual' : 'entrar'));
    this.$('pinBackdrop').hidden = false;
    document.activeElement?.blur();     // que Enter no vuelva a pulsar el botón anterior
  }

  cerrarPin() {
    this.$('pinBackdrop').hidden = true;
    this.secuencia = [];
    this.primera = null;
  }

  _paso(paso, error = '') {
    this.paso = paso;
    this.secuencia = [];
    this.$('pinTexto').textContent = PASOS[paso];
    this.$('pinError').textContent = error;
    this.$('pinError').classList.toggle('show', !!error);
    this._puntos();
  }

  _puntos() { this.$('pinPuntos').textContent = '●'.repeat(this.secuencia.length); }

  _pulsar(dir) {
    if (this.secuencia.length < 12) this.secuencia.push(dir);
    this._puntos();
  }

  async _probarPin() {
    const sec = [...this.secuencia], paso = this.paso;
    if (paso === 'entrar' || paso === 'actual') {
      if (!await this.storage.verificarSecuencia(sec)) return this._paso(paso, 'Secuencia incorrecta.');
      if (paso === 'actual') return this._paso('nueva');
      this.cerrarPin();
      this.acciones.alEntrarModoPrivado();
    } else if (paso === 'nueva') {
      if (sec.length < 4) return this._paso('nueva', 'Usa al menos 4 direcciones.');
      this._paso('repetir');
      this.primera = sec.join('');
    } else {
      if (sec.join('') !== this.primera) return this._paso('nueva', 'No coinciden. Empieza de nuevo.');
      await this.storage.guardarSecuencia(sec);
      const entrar = !this.cambiando;
      this.cerrarPin();
      this.acciones.avisar('Secuencia guardada');
      if (entrar) this.acciones.alEntrarModoPrivado();
    }
  }

  // =====================================================================
  // Modal: perfil
  // =====================================================================
  abrirPerfil() {
    const { nombre, estado } = this.estado.perfil;
    this.$('profileNameInput').value = nombre || 'Anderson';
    this.$('profileStatusInput').value = estado || '';
    this.$('profileAvatarBig').textContent = (nombre || 'A').trim().charAt(0).toUpperCase() || 'A';

    const p = this.estado.progreso;
    this.$('profileRank').textContent = `${p.racha()} días`;
    this.$('profileBestStreak').textContent = `${p.mejorRacha()} días`;
    this.$('profileTotalDays').textContent = Object.keys(p.dias).filter(f => p.esActivo(f)).length;
    this.$('profileBackdrop').hidden = false;
  }

  cerrarPerfil() { this.$('profileBackdrop').hidden = true; }

  _guardarPerfil() {
    const perfil = {
      nombre: this.$('profileNameInput').value.trim() || 'Anderson',
      estado: this.$('profileStatusInput').value.trim()
    };
    this.cerrarPerfil();
    this.acciones.alGuardarPerfil(perfil);
  }

  // =====================================================================
  // Modal: registro de cambios
  // =====================================================================
  abrirChangelog() {
    this.$('changelogList').innerHTML = CHANGELOG.map(v => `
      <section class="cl-version">
        <div class="cl-head"><span class="cl-tag mono">${v.version}</span><span class="cl-title">${v.titulo}</span></div>
        <ul>${v.cambios.map(c => `<li>${c}</li>`).join('')}</ul>
      </section>`).join('');
    this.$('changelogBackdrop').hidden = false;
  }

  cerrarChangelog() { this.$('changelogBackdrop').hidden = true; }

  // =====================================================================
  // Modales: exportar / importar respaldo
  // =====================================================================
  abrirExportar() {
    this.$('exportTextarea').value = this.storage.exportar(this.estado);
    this.$('exportCopiedMsg').style.display = 'none';
    this.$('exportBackdrop').hidden = false;
  }

  cerrarExportar() { this.$('exportBackdrop').hidden = true; }

  async _copiarRespaldo() {
    const ta = this.$('exportTextarea');
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    let copiado = false;
    try {
      await navigator.clipboard.writeText(ta.value);
      copiado = true;
    } catch (e) {
      try { copiado = document.execCommand('copy'); } catch (e2) { copiado = false; }
    }
    const msg = this.$('exportCopiedMsg');
    if (copiado) {
      msg.style.display = 'inline';
      setTimeout(() => { msg.style.display = 'none'; }, 2500);
    } else {
      alert('No se pudo copiar automáticamente. El texto ya está seleccionado: usa Ctrl + C.');
    }
  }

  abrirImportar() {
    this.$('importTextarea').value = '';
    this.$('importError').classList.remove('show');
    this.$('importBackdrop').hidden = false;
  }

  cerrarImportar() { this.$('importBackdrop').hidden = true; }

  /** Lee el texto pegado; si es válido, le pasa el estado nuevo a UI.js (alRestaurar). */
  _restaurarRespaldo() {
    let nuevoEstado;
    try {
      nuevoEstado = this.storage.importar(this.$('importTextarea').value.trim());
    } catch (e) {
      this.$('importError').classList.add('show');
      return;
    }
    this.$('importError').classList.remove('show');
    this.cerrarImportar();
    this.acciones.alRestaurar(nuevoEstado);
  }

  // =====================================================================
  // Modal: apoyo rápido
  // =====================================================================
  abrirApoyo() { this.$('supportBackdrop').hidden = false; }
  cerrarApoyo() { this.$('supportBackdrop').hidden = true; }

  // =====================================================================
  // Enlace de eventos de todos los modales (UI.js lo llama una sola vez)
  // =====================================================================
  enlazarEventos() {
    const on = (id, evento, fn) => this.$(id).addEventListener(evento, fn);
    // Cierra un modal al hacer clic en el fondo oscuro (fuera de la tarjeta)
    const cerrarAlFondo = (idFondo, fn) => on(idFondo, 'click', (e) => { if (e.target.id === idFondo) fn(); });
    // Pulsar Enter dentro de un campo de texto ejecuta la acción principal del modal
    const enterEjecuta = (idCampo, fn) => on(idCampo, 'keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fn(); } });

    // --- Registro de cambios ---
    on('changelogClose', 'click', () => this.cerrarChangelog());
    cerrarAlFondo('changelogBackdrop', () => this.cerrarChangelog());

    // --- PIN ---
    on('pinCancel', 'click', () => this.cerrarPin());
    cerrarAlFondo('pinBackdrop', () => this.cerrarPin());
    on('pinConfirm', 'click', () => this._probarPin());
    on('pinLimpiar', 'click', () => this._paso(this.paso));
    on('pinPad', 'click', (e) => { const b = e.target.closest('[data-dir]'); if (b) this._pulsar(b.dataset.dir); });
    on('secuenciaBtn', 'click', () => { this.cerrarPerfil(); this.abrirPin(true); });
    document.addEventListener('keydown', (e) => {
      if (this.$('pinBackdrop').hidden) return;
      if (TECLAS[e.key]) this._pulsar(TECLAS[e.key]);
      else if (e.key === 'Backspace') this._paso(this.paso);
      else if (e.key === 'Enter' && e.target.id !== 'pinCancel') this._probarPin();
      else return;
      e.preventDefault();
    });

    // --- Apoyo rápido ---
    on('supportClose', 'click', () => this.cerrarApoyo());
    cerrarAlFondo('supportBackdrop', () => this.cerrarApoyo());

    // --- Crear / editar hábito ---
    on('habitCancel', 'click', () => this.cerrarHabito());
    cerrarAlFondo('habitModalBackdrop', () => this.cerrarHabito());
    on('habitSave', 'click', () => this._guardarHabito());
    ['habitNameInput', 'habitDescInput', 'habitTagsInput', 'habitCustomMin'].forEach(id => {
      enterEjecuta(id, () => this._guardarHabito());
    });
    this.$('modeGrid').addEventListener('click', (e) => {
      const tarjeta = e.target.closest('.mode-card');
      if (tarjeta) this._elegirModo(tarjeta.dataset.modo);
    });
    this.$('habitChips').addEventListener('click', (e) => {
      const chip = e.target.closest('.timer-chip');
      if (chip) this._elegirMinutos(Number(chip.dataset.min));
    });
    on('habitCustomMin', 'input', () => this._elegirMinutos(parseInt(this.$('habitCustomMin').value, 10), true));

    // --- Crear / editar tarea ---
    on('taskCancel', 'click', () => this.cerrarTarea());
    cerrarAlFondo('taskModalBackdrop', () => this.cerrarTarea());
    on('taskSave', 'click', () => this._guardarTarea());
    ['taskNameInput', 'taskDescInput', 'taskTagsInput', 'taskCustomMin'].forEach(id => {
      enterEjecuta(id, () => this._guardarTarea());
    });
    this.$('prioGrid').addEventListener('click', (e) => {
      const tarjeta = e.target.closest('[data-prio]');
      if (tarjeta) this._elegirPrioridad(tarjeta.dataset.prio);
    });
    this.$('taskModeGrid').addEventListener('click', (e) => {
      const tarjeta = e.target.closest('.mode-card');
      if (tarjeta) this._elegirModoTarea(tarjeta.dataset.modo);
    });
    this.$('taskChips').addEventListener('click', (e) => {
      const chip = e.target.closest('.timer-chip');
      if (chip) this._elegirMinutosTarea(Number(chip.dataset.min));
    });
    on('taskCustomMin', 'input', () => this._elegirMinutosTarea(parseInt(this.$('taskCustomMin').value, 10), true));

    // --- Eliminar ---
    on('modalCancel', 'click', () => this.cerrarEliminar());
    cerrarAlFondo('modalBackdrop', () => this.cerrarEliminar());
    on('modalConfirm', 'click', () => this._confirmarEliminar());

    // --- Detalle del día (el botón solo actúa sobre HOY: candado estricto) ---
    on('dayToggleBtn', 'click', () => {
      const h = this._habitoDelDia();
      if (!h || !h.puedeMarcarFecha(this.diaCtx.fecha)) return;
      this.acciones.alAlternarHoy(h);
      this._actualizarBotonDia(h, this.diaCtx.fecha);
    });
    this.$('dayTags').addEventListener('click', (e) => {
      const chip = e.target.closest('.tag-chip');
      if (chip) this._alternarEtiquetaNota(chip.dataset.tag);
    });
    on('dayNoteInput', 'input', () => this._pintarEtiquetasDia());
    on('daySave', 'click', () => {
      const h = this._habitoDelDia();
      if (!h) return;
      const fecha = this.diaCtx.fecha;
      const texto = this.$('dayNoteInput').value;
      this.cerrarDia();
      this.acciones.alGuardarNota(h, fecha, texto);
    });
    on('dayCancel', 'click', () => this.cerrarDia());
    cerrarAlFondo('dayBackdrop', () => this.cerrarDia());

    // --- Perfil ---
    on('profileCancel', 'click', () => this.cerrarPerfil());
    cerrarAlFondo('profileBackdrop', () => this.cerrarPerfil());
    on('profileSave', 'click', () => this._guardarPerfil());

    // --- Respaldo ---
    on('exportClose', 'click', () => this.cerrarExportar());
    cerrarAlFondo('exportBackdrop', () => this.cerrarExportar());
    on('exportCopyBtn', 'click', () => this._copiarRespaldo());
    on('importClose', 'click', () => this.cerrarImportar());
    cerrarAlFondo('importBackdrop', () => this.cerrarImportar());
    on('importRestoreBtn', 'click', () => this._restaurarRespaldo());
  }
}
