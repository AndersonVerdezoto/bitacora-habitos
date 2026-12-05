# Bitácora de Hábitos

Aplicación local-first de seguimiento de hábitos, gestión de tareas puntuales y enfoque diario diseñada con estética minimalista para escritorio Linux.

## Características principales

* **Mapa de calor anual:** Visualización de constancia diaria con sistema de rangos progresivos y notas contextuales por día.
* **Integridad estricta:** Candado temporal que únicamente permite registrar el día en curso, evitando la alteración retroactiva de rachas.
* **Sistema de progresión y economía (Sucres):** Acumulación de experiencia (`XP`), subida de niveles y moneda interna (**Sucres**) canjeable por recompensas personalizadas en la **Bóveda**.
* **Tareas y temporizador de enfoque:** Gestión de pendientes con prioridad, cuenta regresiva y cronómetro integrados mediante Web Audio API.
* **Privacidad y almacenamiento local:** Persistencia sin conexión (`localStorage`) con exportación e importación de respaldos en JSON y modo privado protegido con PIN.

## Arquitectura del proyecto

Construido con HTML5, CSS3 modular y JavaScript (ES Modules) aplicando principios SOLID, herencia y polimorfismo:

* `js/Actividad.js`: Clase base abstracta para actividades registrables.
* `js/Habito.js` y `js/Tarea.js`: Especializaciones polimórficas con reglas propias de cálculo de recompensas y validación de fechas.
* `js/ProgresoManager.js`: Motor de experiencia, niveles y contabilidad de Sucres.
* `js/StorageManager.js`: Capa de persistencia y migración de datos.
* `js/ui/`: Vistas desacopladas (`BitacoraView`, `TareasView`, `BovedaView`), gestión de modales (`ModalManager`) y panel de temporizador (`TimerPanel`).

## Ejecución en Linux

1. Clona el repositorio:
```bash
git clone https://github.com/AndersonVerdezoto/bitacora-habitos.git
cd bitacora-habitos
```

2. Abre `index.html` directamente en tu navegador o inicia la aplicación en modo ventana aislada:
```bash
chmod +x iniciar.sh
./iniciar.sh
```

## Hoja de ruta

- [x] Arquitectura modular ES6 y separación de vistas
- [x] Sistema de niveles, XP y economía de Sucres
- [ ] Empaquetado nativo para Linux con Tauri y distribución en formato Flatpak
