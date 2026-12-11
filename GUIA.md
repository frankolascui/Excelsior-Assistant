# Excelsior Asistente · Fase 0: el robot vive

Qué hace ahora: el robot Chip aparece en tu escritorio, sin ventana alrededor, siempre por encima del resto. Flota, parpadea, lo arrastras con el ratón y recuerda dónde lo dejaste. Tiene un icono junto al reloj de Windows para ocultarlo o salir. Cuando lo instalas, arranca solo al encender el PC. Todavía no tiene IA ni conexión con Excelsior: eso llega en las fases 1 a 3.

## 1. Preparar tu PC (una sola vez)

1. **Node.js**: ya lo tienes por Excelsior.
2. **Microsoft C++ Build Tools**: descarga el instalador de "Build Tools para Visual Studio" y marca la carga de trabajo **"Desarrollo para el escritorio con C++"** (en inglés, *Desktop development with C++*). Rust lo necesita para crear el `.exe`.
3. **Rust**: descarga `rustup-init.exe` desde https://rustup.rs y acepta las opciones por defecto (el toolchain `x86_64-pc-windows-msvc`).
4. **WebView2**: Windows 11 ya lo trae. No hay que hacer nada.

Guía oficial: https://v2.tauri.app/start/prerequisites/

## 2. Arrancarlo

```bash
npm install          # descarga las librerías de JavaScript
npm run tauri dev    # abre el robot en modo desarrollo
```

La primera vez tarda unos minutos porque compila Rust. Las siguientes, segundos. En modo desarrollo, si cambias algo de `src/` el robot se actualiza solo.

Para crear el instalador de verdad:

```bash
npm run tauri build
```

El instalador aparece en `src-tauri/target/release/bundle/nsis/`. Al instalarlo, el robot se registra para arrancar con Windows.

## 3. Mapa de archivos

```
public/avatares/robot-chip/   ← el avatar: dibujos + avatar.json
src/                          ← la parte web (React + TypeScript)
  main.tsx                    ← punto de entrada, monta <App/>
  App.tsx                     ← carga el avatar y pinta el personaje
  avatar.ts                   ← lee avatar.json y prepara las rutas
  componentes/Personaje.tsx   ← el robot: parpadeo y arrastre
  App.css                     ← fondo transparente y animación de flotar
src-tauri/                    ← la parte nativa (Rust)
  tauri.conf.json             ← cómo es la ventana
  capabilities/default.json   ← qué permisos tiene la web
  src/lib.rs                  ← bandeja, autoarranque, posición, una sola copia
  Cargo.toml                  ← librerías de Rust
```

La idea clave: **la web dibuja y piensa; Rust solo hace lo que una web no puede** (tocar Windows).

## 4. Explicación paso a paso

### La ventana: `src-tauri/tauri.conf.json`

```json
"width": 200, "height": 170,
"transparent": true,     // fondo invisible
"decorations": false,    // sin barra de título ni botones
"alwaysOnTop": true,     // siempre encima de las demás ventanas
"skipTaskbar": true,     // no aparece en la barra de tareas
"resizable": false,
"shadow": false          // sin sombra de ventana
```

Con esto, Windows dibuja una ventana que no se ve. Lo único visible es lo que pinte la web, y como el CSS pone `background: transparent`, solo se ve el robot.

### Los permisos: `capabilities/default.json`

Tauri es estricto: la web no puede hacer nada con Windows salvo que tú lo permitas. Aquí solo damos `core:window:allow-start-dragging`, el permiso de mover la ventana. Es una buena costumbre de seguridad: cada permiso que añadas, que sea porque lo necesitas.

### El avatar: `public/avatares/robot-chip/avatar.json`

```json
{ "nombre": "Chip", "escala": 2,
  "sprites": { "reposo": "reposo.png", "parpadeo": "parpadeo.png" },
  "personalidad": "Eres Chip, ..." }
```

Un avatar es **datos, no código**. Para crear otro, copias la carpeta, cambias los dibujos y el texto, y en `App.tsx` cambias `AVATAR_ACTUAL`. La `personalidad` aún no se usa: será lo que le digamos a Gemini en la Fase 3.

### `src/avatar.ts`

- `type Avatar` describe qué forma tiene un avatar. TypeScript te avisará si te falta un campo.
- `cargarAvatar(id)` es `async` porque leer un archivo tarda: `await fetch(...)` espera a que llegue, `await respuesta.json()` lo convierte en un objeto, y al final se devuelven las rutas completas de los dibujos.

### `src/App.tsx`

1. `useState` guarda el avatar (al principio `null`, porque aún no ha cargado).
2. `useEffect(..., [])` se ejecuta **una vez** al arrancar: carga el avatar y lo guarda.
3. Mientras carga devuelve `null` (nada). Si falla, enseña el error en rojo. Si va bien, pinta `<Personaje/>`.

### `src/componentes/Personaje.tsx`

- **Parpadeo:** `programarParpadeo` espera entre 3 y 6 segundos al azar, cambia al dibujo de ojos cerrados 150 ms, y se vuelve a programar. El `return` del `useEffect` limpia el temporizador si el componente desaparece (evita fugas).
- **Arrastre:** al pulsar el botón izquierdo (`button === 0`), `getCurrentWindow().startDragging()` le dice a Windows "mueve esta ventana con el ratón".
- `image-rendering: pixelated` en el CSS hace que el pixel art se agrande sin verse borroso.

### `src-tauri/src/lib.rs` (Rust)

Se lee de arriba abajo como una lista de piezas que se enchufan a la app:

1. `single_instance`: si abres el programa dos veces, no salen dos robots; enseña el que ya hay.
2. `window_state`: guarda la posición al cerrar y la recupera al abrir.
3. `autostart`: se registra para arrancar con Windows. Fíjate en `#[cfg(not(debug_assertions))]`: ese bloque **solo existe en la versión instalada**, para no registrar la de pruebas.
4. `crear_bandeja`: crea el icono junto al reloj. Clic izquierdo, mostrar u ocultar. Clic derecho, menú con "Mostrar / ocultar" y "Salir".

En Rust verás `let _ = ventana.hide();`. Significa "intenta ocultarla y, si falla, no pasa nada". El `?` de `crear_bandeja(...)?` significa lo contrario: "si falla, para y devuelve el error".

## 5. Problemas conocidos en Windows

- **El robot coge el foco al hacer clic.** Normal por ahora: cuando lo pulsas, la ventana en la que escribías deja de estar activa. Lo ajustaremos si molesta.
- **La zona transparente alrededor del robot bloquea clics** (es un rectángulo de 200 x 170 px). Es pequeño; si molesta, en una fase posterior se hace que los clics la atraviesen.

## 6. Siguiente fase

Fase 1: iniciar sesión con tu cuenta de Excelsior (Supabase) y mostrar Las 3 de hoy y el próximo recordatorio.
