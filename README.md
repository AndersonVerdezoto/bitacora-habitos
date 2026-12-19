<div align="center">

# Bitácora de Hábitos

**Seguimiento de hábitos, tareas y enfoque diario. Local, privado y sin cuentas.**

![Versión](https://img.shields.io/badge/versión-v2.3.0-5D9C8C?style=flat-square)
![Licencia](https://img.shields.io/badge/licencia-GPL%20v3-blue?style=flat-square)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Plataforma](https://img.shields.io/badge/plataforma-Linux-FCC624?style=flat-square&logo=linux&logoColor=black)
![Datos](https://img.shields.io/badge/datos-100%25%20locales-2A2420?style=flat-square)

</div>

![Captura de la Bitácora](docs/captura.png)

Bitácora es una aplicación de escritorio para llevar tus hábitos día a día. Todo se guarda en tu propio equipo (sin servidores, sin registro, sin internet) y está pensada para ser simple: marcas lo que hiciste hoy, ves tu constancia en un solo mapa y la app te premia por no rendirte.

---

## Características

- **Mapa de calor global.** Un único calendario anual con tu constancia diaria. Los días con notas llevan un punto en la esquina; al tocar una fecha se despliega el resumen agrupado por hábito.
- **Integridad estricta.** Solo se puede registrar el día en curso. No hay forma de editar el pasado ni inflar rachas.
- **Hoguera y Escudos de Hielo.** Cada hábito o tarea suma puntos (`pts`). Al llegar al mínimo diario mantienes tu racha global, y cada 100 pts completas la hoguera y ganas un escudo (máximo 2) que protege automáticamente un día fallado. Esos días aparecen en azul hielo en el mapa.
- **Tareas con prioridad.** Pendientes puntuales que dan 10 pts (20 pts si son de prioridad alta).
- **Temporizador de enfoque.** Cuenta regresiva o cronómetro libre por actividad, con aviso sonoro suave (Web Audio API, sin archivos externos).
- **Hábitos privados.** Se muestran u ocultan en la misma lista y se desbloquean con una secuencia de 4 direcciones (se guarda solo su hash SHA-256). Se bloquean solos tras 90 segundos de inactividad o al perder el foco de la ventana.
- **Respaldos.** Exporta e importa todo tu historial como texto JSON.
- **Tema claro y oscuro.**

## Cómo se puntúa

| Acción | Puntos |
| --- | --- |
| Completar un hábito | Configurable por hábito (por ejemplo 5 o 10 pts) |
| Completar una tarea | 10 pts (20 pts si es prioridad alta) |
| Mínimo diario para mantener la racha | 10 pts |
| Cada 100 pts acumulados | 1 Escudo de Hielo (máximo 2) |

## Arquitectura

HTML5, CSS3 modular y JavaScript puro con ES Modules, sin frameworks ni dependencias. El código aplica herencia y polimorfismo, y separa los datos de la interfaz.

```text
bitacora-habitos/
├── src/                      # La app web (lo que ve el usuario)
│   ├── index.html
│   ├── bitacora-icon.svg
│   ├── fonts/                # Fuentes locales (SIL OFL) con sus licencias
│   ├── css/
│   │   ├── fonts.css         # @font-face de las fuentes locales
│   │   ├── tokens.css        # Variables, temas claro/oscuro, base global
│   │   ├── layout.css        # Barra lateral, saludo, estructura
│   │   ├── components.css    # Botones, modales, toast, temporizador
│   │   └── views.css         # Mapa de calor, tareas, bóveda
│   └── js/
│       ├── main.js           # Punto de entrada
│       ├── UI.js             # Coordinador de la interfaz y auto-bloqueo
│       ├── Actividad.js      # Clase base abstracta
│       ├── Habito.js         # Hábito (hereda de Actividad)
│       ├── Tarea.js          # Tarea (hereda de Actividad)
│       ├── ProgresoManager.js  # Racha global, puntos, Hoguera y Escudos
│       ├── StorageManager.js # Persistencia, respaldos y migración
│       ├── Timer.js          # Reloj reutilizable
│       └── ui/               # Vistas, modales, reloj, iconos y utilidades
├── src-tauri/                # Envoltorio nativo (Tauri)
├── flatpak/                  # Manifiesto y metadatos del Flatpak
└── iniciar.sh                # Lanzador antiguo con navegador (opcional)
```

## Instalación y ejecución (Linux)

### Probar en el navegador (lo más rápido)

**Requisitos:** Python 3 y un navegador moderno.

```bash
git clone https://github.com/AndersonVerdezoto/bitacora-habitos.git
cd bitacora-habitos/src
python3 -m http.server 8765
```

Luego entra a [http://localhost:8765](http://localhost:8765).

> La app usa ES Modules, por eso **no funciona abriendo `index.html` con doble clic**: el navegador bloquea los módulos desde `file://`. Siempre necesita el servidor local.

### Como app nativa (Tauri)

**Requisitos (Fedora):** Rust y las librerías de Tauri 2 (`webkit2gtk4.1-devel` y compañía; ver la [guía oficial](https://v2.tauri.app/start/prerequisites/)), más `cargo install tauri-cli --version "^2" --locked`.

```bash
cargo tauri dev
```

### Como Flatpak

**Requisitos:** `flatpak`, `org.flatpak.Builder` y el runtime `org.gnome.Platform//51` con su SDK, desde Flathub.

```bash
cargo tauri build -b deb
cp src-tauri/target/release/bundle/deb/*_amd64.deb flatpak/bitacora.deb
flatpak run org.flatpak.Builder --force-clean --user --install \
  --repo=flatpak-repo build-dir flatpak/io.github.andersonverdezoto.Bitacora.yml
flatpak run io.github.andersonverdezoto.Bitacora
```

## Tus datos

Todo vive en el almacenamiento local de la app (en el navegador, `localStorage`; en el Flatpak, dentro de `~/.var/app/io.github.andersonverdezoto.Bitacora/`). Cada forma de ejecutarla guarda sus datos por separado, y si limpias los datos o cambias de equipo los pierdes. Usa **Perfil → Exportar respaldo** de vez en cuando y guarda el texto en un lugar seguro. Para recuperarlo, usa **Importar respaldo**.

## Hoja de ruta

- [x] Arquitectura modular con ES Modules y vistas separadas
- [x] Sistema de puntos, Hoguera y Escudos de Hielo
- [x] Hábitos privados con secuencia y auto-bloqueo
- [x] Empaquetado nativo para Linux con Tauri
- [x] Distribución en formato Flatpak (instalación local)
- [ ] Publicación en Flathub (requiere capturas de pantalla)

## Licencia

Distribuido bajo la licencia **GNU GPL v3.0 o posterior** (`GPL-3.0-or-later`). Consulta el archivo [`LICENSE`](LICENSE) para más detalles.

Las fuentes incluidas en `fonts/` (Source Serif 4, Public Sans y JetBrains Mono) se distribuyen bajo la licencia **SIL Open Font License 1.1**; cada una trae su texto en esa misma carpeta.

## Autor

Desarrollado por **Anderson Verdezoto** · [@AndersonVerdezoto](https://github.com/AndersonVerdezoto)
