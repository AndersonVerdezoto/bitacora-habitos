// js/main.js
// Punto de entrada: carga los datos, conecta la UI con el StorageManager y el ProgresoManager,
// y controla el splash.

import { StorageManager } from './StorageManager.js';
import { ProgresoManager } from './ProgresoManager.js';
import { UI } from './UI.js';

const DURACION_SPLASH_MS = 700;   // tiempo que se ve la pantalla de carga
const FUNDIDO_SPLASH_MS = 450;    // debe coincidir con la transición de opacidad en styles.css

// El splash se programa primero para que SIEMPRE se oculte, incluso si algo falla más abajo.
const splash = document.getElementById('splash');
if (splash) {
  setTimeout(() => {
    splash.classList.add('splash-hide');                          // desvanecimiento suave
    setTimeout(() => splash.remove(), FUNDIDO_SPLASH_MS + 50);    // se retira del DOM al terminar
  }, DURACION_SPLASH_MS);
}

try {
  const estado = StorageManager.cargar();       // 1. leer datos guardados (hábitos, tareas, progreso...)

  // 2. El ProgresoManager (XP, Sucres, recompensas) viene dentro del estado cargado.
  //    Si por cualquier motivo no es una instancia válida, se crea uno vacío para no romper la app.
  const progreso = estado.progreso instanceof ProgresoManager
    ? estado.progreso
    : new ProgresoManager(estado.progreso || {});
  estado.progreso = progreso;
  if (!Array.isArray(estado.tareas)) estado.tareas = [];

  const app = new UI(estado, StorageManager, progreso);   // 3. la UI recibe estado, storage y progreso
  app.iniciar();                                          // 4. pintar y activar eventos
} catch (e) {
  console.error('Error al iniciar la aplicación', e);
}
