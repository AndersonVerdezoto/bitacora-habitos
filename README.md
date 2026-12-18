# Bitácora de Hábitos

Aplicación local-first de seguimiento de hábitos, gestión de tareas puntuales y enfoque diario diseñada con estética minimalista para escritorio Linux.

## Características principales

* **Mapa de calor global:** Visualización anual unificada de constancia diaria con notas contextuales por día (indicador discreto en la esquina y resumen desplegable al tocar cada fecha).
* **Integridad estricta:** Candado temporal que únicamente permite registrar el día en curso, evitando la alteración retroactiva de rachas.
* **Hoguera y Escudos de Hielo:** Sistema unificado de puntos diarios (`pts`) que reemplaza XP, niveles y Sucres. Cada ciclo de 100 pts completa la hoguera y otorga hasta 2 escudos automáticos para proteger la racha.
* **Tareas y temporizador de enfoque:** Gestión de pendientes con prioridad (10 o 20 pts), cuenta regresiva y cronómetro integrados mediante Web Audio API.
* **Privacidad y almacenamiento local:** Persistencia sin conexión (`localStorage`) con exportación e importación de respaldos en JSON, filtro de hábitos privados en la misma vista, desbloqueo por secuencia cardinal (hash SHA-256) y auto-bloqueo tras 90 segundos de inactividad o al perder el foco.

## Arquitectura del proyecto

Construido con HTML5, CSS3 modular y JavaScript (ES Modules) aplicando principios SOLID, herencia y polimorfismo:

* `js/Actividad.js`: Clase base abstracta para actividades registrables.
* `js/Habito.js` y `js/Tarea.js`: Especializaciones polimórficas con reglas propias de puntuación y validación de fechas.
* `js/ProgresoManager.js`: Motor de racha global, contabilidad de puntos diarios, Hoguera y Escudos de Hielo.
* `js/StorageManager.js`: Capa de persistencia, respaldos y migración de datos.
* `js/UI.js`: Coordinador principal de la interfaz, control de sesiones y auto-bloqueo.
* `js/ui/`: Vistas desacopladas (`BitacoraView`, `TareasView`, `BovedaView`), gestión de modales (`ModalManager`), panel de temporizador (`TimerPanel`), iconos y utilidades.

## Ejecución en Linux

1. Clona el repositorio:
```bash
git clone [https://github.com/AndersonVerdezoto/bitacora-habitos.git](https://github.com/AndersonVerdezoto/bitacora-habitos.git)
cd bitacora-habitos