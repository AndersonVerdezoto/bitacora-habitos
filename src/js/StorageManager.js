// js/StorageManager.js
// Todo lo relacionado con guardar/cargar/exportar/importar. No toca el DOM.

import { Habito } from './Habito.js';
import { Tarea } from './Tarea.js';
import { ProgresoManager } from './ProgresoManager.js';

export class StorageManager {
  static CLAVE = 'anderson-habit-tracker-v2.2';      // clave propia de esta rama
  static CLAVE_ORIGEN = 'anderson-habit-tracker-v2'; // datos de main: SOLO se leen
  static bloqueado = false;                          // true si la carga falló: no sobrescribir
  static CLAVE_TEMA = 'anderson-habit-tracker-theme';
  static CLAVE_SIDEBAR = 'anderson-habit-tracker-sidebar';

  /** Estado vacío por defecto. */
  static estadoInicial() {
    return {
      habitos: [],
      adicciones: [],
      tareas: [],
      progreso: new ProgresoManager(),
      seleccionado: null,
      seleccionadoAdiccion: null,
      perfil: { nombre: 'Anderson', estado: '' }
    };
  }

  // ---------- Guardar / cargar ----------

  static guardar(estado) {
    if (StorageManager.bloqueado) return;
    try {
      localStorage.setItem(StorageManager.CLAVE, JSON.stringify(StorageManager._serializar(estado)));
    } catch (e) {
      console.error('No se pudo guardar el almacenamiento local', e);
    }
  }

  static cargar() {
    try {
      const propio = localStorage.getItem(StorageManager.CLAVE);
      const raw = propio || localStorage.getItem(StorageManager.CLAVE_ORIGEN);
      if (raw) {
        const estado = StorageManager._deserializar(JSON.parse(raw));
        if (!propio) StorageManager.guardar(estado);   // fija la migración una sola vez
        return estado;
      }
    } catch (e) {
      StorageManager.bloqueado = true;
      console.error('No se pudo cargar; no se guardará nada para no borrar tus datos', e);
    }
    return StorageManager.estadoInicial();
  }

  // ---------- Exportar / importar (texto JSON) ----------

  /** Devuelve el respaldo como texto JSON. */
  static exportar(estado) {
    const payload = {
      ...StorageManager._serializar(estado),
      exportedAt: new Date().toISOString()
    };
    return JSON.stringify(payload, null, 2);
  }

  /**
   * Convierte el texto de un respaldo en un estado nuevo.
   * Lanza un error si el texto no es un JSON válido.
   */
  static importar(texto) {
    const datos = JSON.parse(texto);
    if (typeof datos !== 'object' || datos === null || Array.isArray(datos)) {
      throw new Error('Formato de respaldo inválido');
    }
    const estado = StorageManager._deserializar(datos);
    StorageManager.bloqueado = false;                 // un respaldo válido reemplaza los datos dañados
    return estado;
  }

  // ---------- Secuencia de Privados (solo se guarda "sal:hash") ----------

  static CLAVE_SECUENCIA = 'anderson-habit-tracker-v2.2-secuencia';   // no viaja en los respaldos

  static async _hash(sal, secuencia) {
    const bytes = new TextEncoder().encode(`${sal}:${secuencia.join('')}`);
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  static haySecuencia() { return !!localStorage.getItem(StorageManager.CLAVE_SECUENCIA); }

  static async guardarSecuencia(secuencia) {
    const sal = crypto.randomUUID();      // sal: valor al azar para que el hash no sea predecible
    localStorage.setItem(StorageManager.CLAVE_SECUENCIA, `${sal}:${await StorageManager._hash(sal, secuencia)}`);
  }

  static async verificarSecuencia(secuencia) {
    const [sal, hash] = (localStorage.getItem(StorageManager.CLAVE_SECUENCIA) || '').split(':');
    return !!hash && hash === await StorageManager._hash(sal, secuencia);
  }

  // ---------- Tema (claro/oscuro) ----------

  static cargarTema() {
    try { return localStorage.getItem(StorageManager.CLAVE_TEMA); } catch (e) { return null; }
  }

  static guardarTema(tema) {
    try { localStorage.setItem(StorageManager.CLAVE_TEMA, tema); } catch (e) { /* sin acceso a storage */ }
  }

  // ---------- Barra lateral (abierta/contraída) ----------

  static cargarSidebar() {
    try { return localStorage.getItem(StorageManager.CLAVE_SIDEBAR); } catch (e) { return null; }
  }

  static guardarSidebar(estado) {
    try { localStorage.setItem(StorageManager.CLAVE_SIDEBAR, estado); } catch (e) { /* sin acceso a storage */ }
  }

  // ---------- Conversión interna (objetos <-> JSON) ----------
  // El JSON conserva el formato anterior (habits/addictions/completions/notes/profile...) para no
  // romper datos viejos. Lo nuevo de la v2.1 (tasks, progress) es opcional al leer: si falta, se
  // inicializa vacío.

  /** Estado (con instancias) -> objeto plano para JSON. */
  static _serializar(estado) {
    const separar = (lista) => ({
      items: lista.map(h => ({
        id: h.id,
        name: h.nombre,
        emoji: h.emoji,
        color: h.color,
        puntos: h.puntos,
        createdAt: h.fechaCreacion,          // se conserva el nombre antiguo de la clave
        timerMinutos: h.timerMinutos,
        modoTiempo: h.modoTiempo,
        descripcion: h.descripcion,
        etiquetas: h.etiquetas
      })),
      completions: Object.fromEntries(lista.map(h => [h.id, h.completions])),
      notes: Object.fromEntries(lista.map(h => [h.id, h.notes])),
      timeLogs: Object.fromEntries(lista.map(h => [h.id, h.tiempos]))
    });
    const h = separar(estado.habitos);
    const a = separar(estado.adicciones);
    const progreso = estado.progreso || new ProgresoManager();

    return {
      habits: h.items, completions: h.completions, notes: h.notes, timeLogs: h.timeLogs,
      selected: estado.seleccionado,
      addictions: a.items, addictionCompletions: a.completions, addictionNotes: a.notes,
      addictionTimeLogs: a.timeLogs,
      selectedAddiction: estado.seleccionadoAdiccion,
      profile: { name: estado.perfil.nombre, status: estado.perfil.estado },
      // --- Nuevo en v2.1 ---
      tasks: (estado.tareas || []).map(t => ({
        id: t.id,
        name: t.nombre,
        descripcion: t.descripcion,
        etiquetas: t.etiquetas,
        modoTiempo: t.modoTiempo,
        timerMinutos: t.timerMinutos,
        tiempoInvertido: t.tiempoInvertido,
        completada: t.completada,
        fechaCompletada: t.fechaCompletada,
        prioridad: t.prioridad,
        fechaCreacion: t.fechaCreacion
      })),
      progress: progreso.aJSON()
    };
  }

  /** Objeto plano del JSON -> estado (con instancias). */
  static _deserializar(p) {
    const habitos = StorageManager._crearHabitos(p.habits, p.completions, p.notes, p.timeLogs);
    const adicciones = StorageManager._crearHabitos(p.addictions, p.addictionCompletions, p.addictionNotes, p.addictionTimeLogs);
    const perfil = p.profile || {};
    const tareas = StorageManager._crearTareas(p.tasks);
    const progreso = p.progress?.version === '2.2'
      ? new ProgresoManager(p.progress)
      : ProgresoManager.migrar(p.progress, [...habitos, ...adicciones], tareas);
    return {
      habitos,
      adicciones,
      tareas,
      progreso,
      seleccionado: p.selected || (habitos[0] && habitos[0].id) || null,
      seleccionadoAdiccion: p.selectedAddiction || (adicciones[0] && adicciones[0].id) || null,
      perfil: { nombre: perfil.name || 'Anderson', estado: perfil.status || '' }
    };
  }

  static _crearHabitos(lista = [], completions = {}, notes = {}, timeLogs = {}) {
    return (Array.isArray(lista) ? lista : []).map(h => new Habito({
      id: h.id,
      nombre: h.name,
      emoji: h.emoji || '',
      color: h.color,
      puntos: h.puntos,
      fechaCreacion: h.fechaCreacion || h.createdAt,   // si falta, Habito la infiere de los días marcados
      completions: (completions || {})[h.id] || {},
      notes: (notes || {})[h.id] || {},
      tiempos: (timeLogs || {})[h.id] || {},
      timerMinutos: h.timerMinutos || 0,       // hábitos viejos no lo tienen → 0
      modoTiempo: h.modoTiempo,                // si falta, se deduce de timerMinutos
      descripcion: h.descripcion || '',
      etiquetas: h.etiquetas || []
    }));
  }

  static _crearTareas(lista = []) {
    return (Array.isArray(lista) ? lista : []).map(t => new Tarea({
      id: t.id,
      nombre: t.name,
      descripcion: t.descripcion || '',
      etiquetas: t.etiquetas || [],
      modoTiempo: t.modoTiempo,
      timerMinutos: t.timerMinutos || 0,
      tiempoInvertido: t.tiempoInvertido || 0,
      completada: t.completada,
      fechaCompletada: t.fechaCompletada,
      prioridad: t.prioridad,
      fechaCreacion: t.fechaCreacion
    }));
  }
}
