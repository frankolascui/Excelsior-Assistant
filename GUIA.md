# Excelsior Asistente

Fases hechas: **0** (el robot vive) y **1** (conectado a Excelsior). La Fase 1 está explicada al final.

# Fase 0: el robot vive

Qué hace ahora: el robot Chip aparece en tu escritorio, sin ventana alrededor, siempre por encima del resto. Flota, parpadea, lo arrastras con el ratón y recuerda dónde lo dejaste. Tiene un icono junto al reloj de Windows para ocultarlo o salir. Cuando lo instalas, arranca solo al encender el PC. Todavía no tiene IA ni conexión con Excelsior: eso llega en las fases 1 a 3.

## 1. Preparar tu PC

Primero descomprime el código en su propia carpeta (por ejemplo `C:\Users\frank\excelsior-asistente`) y abre la terminal **dentro de esa carpeta**. Los comandos de npm buscan el `package.json` en la carpeta donde estás.
 (una sola vez)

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

# Fase 1: conectado a Excelsior

Qué hace: haces **clic** en Chip (sin arrastrar) y se abre un bocadillo encima. La primera vez te pide entrar con tu cuenta de Excelsior: email y código, igual que en la web. Después enseña **Las 3 de hoy** y **los recordatorios de hoy**. Cuando un recordatorio llega a su hora, sale un aviso de Windows, Chip se agita con un "!" y se abre el bocadillo. Si cambias algo en la web, el robot se entera solo.

**El robot solo lee, nunca escribe.** Así es imposible que estropee tu partida. Escribir (marcar misiones, crear recordatorios) llegará más adelante y con cuidado.

## Cómo guarda Excelsior tus datos (lo que descubrí leyendo su código)

La web no usa una tabla por cada cosa: guarda **toda tu partida como un único JSON** en la tabla `saves`, una fila por usuario. Dentro de ese JSON están `quests` (misiones), `priorities` (Las 3 de hoy, por día), `reminders`, `events`, `activeTimer` (el pomodoro en curso)…

Cuando la web guarda, manda un aviso diminuto por un canal de *Realtime* cuyo nombre sale de tu id y tu email. El robot calcula el mismo nombre y escucha ese canal.

## Archivos nuevos

```
src/excelsior/config.ts       ← dirección y clave PÚBLICA de Supabase (las mismas que la web)
src/excelsior/cliente.ts      ← entrar con email+código, leer la partida, escuchar cambios
src/excelsior/partida.ts      ← tipos y cálculos: Las 3 de hoy, recordatorios de hoy, vencidos
src/excelsior/useExcelsior.ts ← hook que junta sesión + partida + recarga automática
src/componentes/Login.tsx     ← formulario de 2 pasos
src/componentes/Panel.tsx     ← el bocadillo con tus datos
src/avisos.ts                 ← notificaciones de Windows y memoria de lo ya avisado
src/atravesable.ts            ← deja pasar los clics por las zonas transparentes
```

## Explicación paso a paso

### ¿Por qué la clave de Supabase puede estar en el código?

La `anon key` es pública a propósito; la web también la lleva. Lo que protege tus datos son las **reglas por fila (RLS)**: Supabase solo deja leer la fila de `saves` cuyo `user_id` es el de quien ha iniciado sesión. Sin tu código del correo, nadie lee nada. La clave que **nunca** puede ir en una app es la `service_role`.

### `cliente.ts`

- `enviarCodigo` usa `shouldCreateUser: false`: desde el robot no se pueden crear cuentas, solo entrar en una que ya existe.
- `leerPartida` hace `select("state")` en `saves` filtrando por tu `user_id`, y `maybeSingle()` porque esperamos una fila o ninguna.
- `escucharCambios` se suscribe al canal y, cuando llega el evento `saved`, vuelve a leer.

### `partida.ts`: funciones puras

Son funciones que reciben datos y devuelven datos, sin tocar internet ni la pantalla. Así son fáciles de entender y de probar.

- `claveDia` convierte una fecha en `"2026-12-12"`, el mismo formato que Excelsior.
- `lasTresDeHoy` busca los ids de hoy en `priorities` y los cambia por las misiones de verdad. El `.filter(...)` quita las que borraste.
- `momento` junta `day` y `time` en una fecha. Sin la `Z` final, JavaScript la entiende como **hora local**.
- `recordatoriosVencidos`: los de hoy, sin hacer, cuya hora ya pasó.

### `useExcelsior.ts`: un hook propio

Un *hook* es una función de React que guarda estado y reacciona a cambios. Este hace tres cosas:

1. Recupera la sesión guardada al arrancar, para que no tengas que entrar cada vez.
2. Cuando hay sesión, lee la partida.
3. Escucha el canal y, por si se pierde algún aviso, vuelve a leer cada 5 minutos.

### `App.tsx`: el reloj y el vigilante

- Un **reloj** actualiza `ahora` cada 30 segundos. También sirve para que a medianoche cambien Las 3 de hoy.
- El **vigilante** es un `useEffect` que se ejecuta con cada tic. Busca recordatorios vencidos que aún no se han avisado y, para cada uno, manda la notificación, lo apunta como avisado y abre el bocadillo.
- Lo avisado se guarda con la clave `id@día T hora`. Si cambias la hora en la web, vuelve a avisar.

### `Personaje.tsx`: ¿clic o arrastre?

Antes, al pulsar, empezaba a arrastrar enseguida y no había forma de hacer clic. Ahora se apunta dónde pulsaste. Si el ratón se mueve más de 4 px con el botón pulsado, es arrastre. Si sueltas sin moverte, es clic.

### `atravesable.ts`

La ventana mide siempre 320 x 470, lo justo para el robot y el bocadillo. Al principio la agrandábamos al abrir el bocadillo, pero Windows mueve y cambia el tamaño en dos pasos, y el robot daba un salto.

Ahora, 20 veces por segundo, se mira dónde está el ratón (`cursorPosition`). Con `document.elementFromPoint` se comprueba si está encima del robot o del bocadillo. Si lo está, la ventana acepta clics. Si no, `setIgnoreCursorEvents(true)` hace que los clics atraviesen la ventana hasta lo que hay detrás.

### Permisos nuevos (`capabilities/default.json`)

`allow-set-ignore-cursor-events` sirve para dejar pasar los clics, y `notification:default` para los avisos.

## Límites conocidos

- La sesión se guarda en el almacenamiento interno del robot, no en el llavero de Windows. Para una app solo tuya en tu PC es razonable; lo mejoraremos antes de compartirla.
- En modo `tauri dev`, Windows puede no enseñar los avisos: solo funcionan bien con la app instalada.
- Los recordatorios sin hora no avisan: solo salen en la lista.
- Si el PC está apagado a la hora del recordatorio, avisa al encenderlo (si sigue siendo el mismo día).

## Siguiente fase

Fase 2: iniciar y parar el Deep Work de Excelsior desde Chip. Es la primera vez que el robot **escribirá** en tu partida, así que lo haremos con cuidado para no chocar con la web.
