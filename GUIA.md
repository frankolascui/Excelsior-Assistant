# Excelsior Asistente

Hecho: **Fase 0** (el robot vive), **Fase 1** (conectado a Excelsior) **MVP: cerebro** (chat con IA, Coffee Time y voz) y **v2a: oído y escondite** (micrófono, Ctrl+Alt+C y esconderse). Cada una está explicada abajo, en orden.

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

# MVP: el cerebro de Chip

Qué hace: el bocadillo tiene dos pestañas. En **Hablar** chateas con Chip, que conoce tu día: Las 3 de hoy, tu agenda de los próximos 7 días (con las repeticiones), tus recordatorios y tus misiones pendientes. Te responde por escrito y **en voz alta** con las voces de Windows. El botón **☕ Coffee Time** (o escribir "Coffee Time") le pide el briefing de la semana y un plan para hoy. En **Hoy** está lo de la Fase 1.

## Activarlo (una sola vez, 10 minutos)

Chip necesita una **función de servidor** en tu Supabase, porque es la única que conoce la clave de Gemini. El código está en `supabase/functions/chip-chat/index.ts`.

1. **Clave de Gemini.** Entra en https://aistudio.google.com/apikey con tu cuenta de Google y pulsa "Create API key". Cópiala y no se la pases a nadie.
2. **Secretos en Supabase.** En https://supabase.com/dashboard, abre el proyecto de Excelsior. Ve a **Edge Functions → Secrets** y añade dos:
   - `CHIP_GEMINI_API_KEY` = la clave del paso 1 (si no la pones, Chip usa `GEMINI_API_KEY`, la de Academy, si existe)
   - `CHIP_EMAILS` = tu email de Excelsior (solo esas cuentas podrán usar a Chip y gastar tu cuota)
3. **Crear la función.** En **Edge Functions**, crea una función nueva desde el editor del navegador y llámala exactamente `chip-chat`. Borra el código de ejemplo, pega el contenido de `supabase/functions/chip-chat/index.ts` y despliégala.
4. Abre Chip, ve a **Hablar** y escribe "hola".

Si algo falla, el bocadillo te dice el motivo (por ejemplo "Falta el secreto GEMINI_API_KEY").

## Archivos nuevos

```
supabase/functions/chip-chat/index.ts ← la función de servidor (se ejecuta en Supabase, no en tu PC)
src/cerebro/contexto.ts                ← resume tu día en texto para la IA + la petición del Coffee Time
src/cerebro/agenda.ts                  ← calcula qué eventos caen cada día (con repeticiones)
src/cerebro/chat.ts                    ← manda la conversación a la función
src/cerebro/voz.ts                     ← habla con las voces de Windows
src/componentes/Chat.tsx               ← la pestaña Hablar
```

## Explicación paso a paso

### El viaje de un mensaje

1. Escribes en el chat.
2. `contexto.ts` escribe un texto con la personalidad de Chip (de `avatar.json`), la fecha y hora, y el resumen de tu día.
3. `chat.ts` llama a `supabase.functions.invoke("chip-chat", …)`. Supabase añade sola tu sesión a la petición.
4. La función comprueba que tienes sesión y que tu email está en `CHIP_EMAILS`, recorta lo que llega (como mucho 20 mensajes de 4000 letras) y llama a Gemini con la clave secreta.
5. La respuesta vuelve, se pinta en el chat y `voz.ts` la lee en voz alta. Mientras habla, Chip da saltitos.

### ¿Por qué la IA no recibe toda tu partida?

Le pasamos solo un resumen: Las 3, 7 días de agenda, recordatorios y 25 misiones. Así es más barato (menos texto = menos tokens), más rápido y más privado. Además, la regla "No inventes tareas: usa solo los datos de abajo" reduce que la IA se invente cosas.

### `agenda.ts`

Excelsior guarda un evento que se repite **una sola vez**, con su regla (`daily`, `weekdays`, `weekly`, `custom`). Para saber si cae un día concreto hay que calcularlo. Es una copia de la función `occursOn` de Excelsior, para que el robot y la web cuenten igual.

### Coffee Time

No es magia: es una petición fija (`PETICION_COFFEE_TIME`) y un modelo algo más listo (`gemini-flash-latest`). En el chat se ve "Coffee Time", pero a la IA le llega la petición completa.

### La voz (`voz.ts`)

Usa la *Web Speech API*: `speechSynthesis.speak()` con una voz en español de Windows. Es gratis y funciona sin internet. `pitch: 1.3` la hace un poco más aguda. El botón 🔊/🔇 la apaga, y se acuerda de tu elección.

### El bocadillo ya no se borra al cerrarlo

Antes, cerrar el bocadillo lo destruía. Ahora solo se oculta (`hidden`), así que la conversación sigue ahí al volver a abrirlo.

## Límites conocidos

- Cada mensaje vuelve a enviar el contexto entero. Con la capa gratuita de Gemini no cuesta dinero, pero tiene límites por minuto y por día.
- En la capa gratuita, Google puede usar lo que envías para mejorar sus productos (ver el plan).
- Si Windows no tiene ninguna voz en español instalada, usa la que haya. Puedes añadir voces en Configuración → Hora e idioma → Voz.

# v2a: oído y escondite

Qué hace: ahora puedes **hablarle**. Pulsa 🎤 (o el atajo **Ctrl+Alt+C**, desde cualquier aplicación) y habla; Chip se pone atento con un brillo naranja y, cuando te callas (1,3 s), te contesta. Si no usas a Chip durante 5 minutos (se cambia en la pestaña Hoy), **se esconde**: reaparece con Ctrl+Alt+C, con el icono junto al reloj o cuando vence un recordatorio. **Todavía no responde a "Oye Chip" sin tocar nada**: ver "Por qué aún no hay palabra clave".

## Cómo se oye (y por qué no usamos el reconocimiento del navegador)

El navegador trae `SpeechRecognition` (voz a texto), pero en Edge no es fiable: según una [respuesta en Microsoft Q&A](https://learn.microsoft.com/en-us/answers/a/2054895) suele fallar con "language not supported". No encontré nada que diga que WebView2 lo soporte, así que no apostamos por él. Hacemos esto en su lugar:

1. `audio.ts` abre el micrófono y graba el sonido "en crudo" (números).
2. Detecta cuándo empiezas a hablar (volumen por encima de `UMBRAL_VOZ`) y cuándo terminas (`SILENCIO_FINAL_MS` sin voz). Si en 6 s no dices nada, cancela. Tope de 25 s.
3. Empaqueta el sonido como un WAV pequeño. WAV y no webm, porque la lista oficial de formatos de audio de Gemini incluye WAV.
4. Se lo manda a la función `chip-chat`, que se lo da a Gemini. **Gemini escucha, transcribe y contesta en una sola llamada**, y devuelve las dos cosas: lo que entendió (sale en el chat con 🎤) y la respuesta.

Ventaja: el español de Gemini es mucho mejor que el de un reconocedor pequeño, y no instalamos nada. Inconveniente: el audio sale de tu PC hacia Google (en la capa gratuita, Google puede usarlo para mejorar sus productos).

## Qué hay que actualizar

1. **La función de Supabase.** Cambió: ahora acepta audio. Copia `supabase/functions/chip-chat/index.ts` y despliégala de nuevo, con el mismo nombre `chip-chat`.
2. `git pull`, `npm install` y `npm run tauri dev`. La primera vez que pulses 🎤, Windows te preguntará si dejas usar el micrófono: di que sí. Si dijiste que no, se cambia en Configuración de Windows, Privacidad, Micrófono.

## Archivos nuevos y cambiados

```
src/cerebro/audio.ts          ← grabar, detectar silencio, empaquetar WAV (con pruebas de las partes puras)
src/useEsconderse.ts          ← cuenta atrás para esconderse + mostrar la ventana
src-tauri/src/lib.rs          ← atajo global Ctrl+Alt+C (plugin global-shortcut)
supabase/functions/chip-chat  ← acepta `audio` y devuelve `transcripcion`
```

## Explicación

- **Funciones puras y funciones con micrófono.** En `audio.ts`, `volumen`, `codificarWav` y `aBase64` solo calculan, así que las probé con un seno de 1 s: cabecera correcta, tamaño exacto, recorte de valores fuera de rango y ida y vuelta de base64. `grabarVoz` es la que toca el micrófono, y esa no la he podido probar sin uno.
- **`volumen` (RMS):** eleva cada muestra al cuadrado, hace la media y saca la raíz. Es la medida estándar de "cuánto suena".
- **El atajo.** Rust registra `ctrl+alt+c` con el plugin `global-shortcut`. Al pulsarlo hace dos cosas: muestra la ventana y manda a la web el evento `invocar`. `App.tsx` lo escucha, abre la pestaña Hablar y sube un contador; `Chat.tsx` ve que sube y empieza a escuchar. Si otro programa usa ya ese atajo, Chip arranca igual (`let _ =` ignora el error).
- **Esconderse.** `useEsconderse` arranca un `setTimeout` solo cuando "no pasa nada" (bocadillo cerrado, sin hablar, sin escuchar, sin aviso). Cualquier clic o gesto cancela y reinicia la cuenta. Al acabar, `hide()` oculta la ventana, pero el programa sigue vivo.
- **Un detalle de Windows:** con la ventana oculta, el navegador interno puede frenar los temporizadores. Los avisos de recordatorios podrían llegar con hasta un minuto de retraso.

## El micrófono no capta

Cuando grabas, el bocadillo enseña una **barra naranja de volumen**. Es la mejor pista:

- **La barra se mueve al hablar, pero Chip no responde:** el micrófono llega bien. El fallo está después (la función de Supabase o Gemini), y el bocadillo debería enseñar un error.
- **La barra no se mueve nada:** el sonido no llega. Mira el mensaje que sale en rojo, que ahora dice la causa:
  - *Sin permiso:* Configuración de Windows, Privacidad y seguridad, Micrófono. Activa el acceso al micrófono y, **muy importante**, **«Permitir que las aplicaciones de escritorio accedan al micrófono»**. Chip cuenta como aplicación de escritorio.
  - *No encuentra ningún micrófono:* Configuración, Sistema, Sonido, Entrada. Comprueba que el tuyo es el predeterminado y que el volumen de entrada no está a cero.
  - *Ocupado:* otra aplicación (Discord, Teams, el navegador) lo tiene abierto. Ciérrala.
- Si Windows nunca te preguntó el permiso y no hay error claro, es posible (esto es una hipótesis mía, no lo he comprobado) que el navegador interno de Chip lo haya denegado una vez y lo recuerde. Cierra Chip del todo y borra la carpeta `%LOCALAPPDATA%\com.nicolas.excelsiorasistente\EBWebView`; la próxima vez volverá a preguntar.

Cambios de esta versión: el micrófono se «despierta» a mano si el navegador lo dejó en pausa (pasa con el atajo Ctrl+Alt+C, que no es un clic tuyo), y el nivel de voz ya no es fijo: Chip mide 0,4 s de ruido de fondo al empezar y exige tres veces ese volumen para considerar que hablas (nunca menos de 0,006). Antes un micrófono flojo podía no superar el umbral.

## Sale «🎤 (no se entiende)»

Significa que **el micrófono sí funciona**: el audio llegó a Gemini, pero no pudo sacar palabras. Causas posibles:

1. **Audio demasiado bajo.** Los micrófonos flojos dan un audio casi inaudible. Ahora Chip lo sube de volumen (hasta 20 veces) antes de enviarlo.
2. **No grabó tu voz.** Bajo la conversación hay un reproductor **«Lo que se grabó»**: pulsa ▶ y escúchalo. Si suena vacío, con ruido, cortado o muy bajo, el problema está en la captura. Si suena bien, el problema está en Gemini o en la función.
3. **El modelo.** `gemini-3.1-flash-lite` está pensado para ser rápido y barato; no he podido comprobar lo bien que entiende audio en español. Si el audio suena bien y aun así no lo entiende, la prueba siguiente es usar el modelo `gemini-flash-latest` también para voz.

## Por qué aún no hay palabra clave ("Oye Chip")

Lo he investigado y hay tres hechos:

- **Picovoice Porcupine** era la opción fácil y gratuita, pero [Picovoice confirmó que el plan gratuito termina el 30 de junio de 2026](https://community.home-assistant.io/t/fyi-picovoice-confirmed-free-tier-accesskeys-will-stop-working-after-june-30-2026/1012744) y que no habrá plan no comercial. Descartada.
- **openWakeWord** es gratuito, pero para "Oye Chip" hay que entrenar un modelo propio (un hilo describe unas 1-2 horas generando voces sintéticas con Piper); un usuario cuenta que le fue mal con palabras en japonés.
- **Vosk en el navegador** ([vosk-browser](https://github.com/ccoreilly/vosk-browser), con el modelo pequeño `vosk-model-small-es-0.42`, 39 MB, Apache 2.0) reconoce voz en local. **No he podido verificar** que vosk-browser permita restringir el vocabulario a "oye chip", ni su estado de mantenimiento.

Además, escuchar siempre el micrófono tiene un coste en CPU y en privacidad (la luz de micrófono de Windows estaría siempre encendida). Por eso no lo he construido a ciegas: primero hay que comprobar que el micrófono funciona en tu PC, y después hacer una prueba corta de Vosk.

## Siguiente

Prueba de Vosk con "Oye Chip" (v2b). Si no es fiable, la alternativa que ya funciona es Ctrl+Alt+C.

---

## Panel, personalidad y avatar (18 dic)

**Actualizar:** `git pull`, `npm install` y **cierra y abre otra vez** `npm run tauri dev` (la ventana ha cambiado de tamaño: 340×580).

**Panel.** Ahora tiene cabecera (cara de Chip + estado) y tres pestañas:
- 💬 **Hablar**: respuestas rápidas (¿Qué tengo hoy?, ¿Qué hago ahora?, Coffee Time, Resume mi semana) y «Nueva conversación».
- 📋 **Hoy**: Las 3 con barra de progreso, agenda de hoy, recordatorios (atrasados en rojo).
- ⚙ **Ajustes**: estilo de personalidad, notas para Chip, esconderse, voz, aviso de prueba y cerrar sesión.

**Personalidad.** Hay tres estilos (Compañero, Entrenador, Zen) definidos en `public/avatares/robot-chip/avatar.json`, campo `personalidades`. Tus notas (hasta 600 caracteres, p. ej. «Llámame Nico») se guardan en este PC y tienen prioridad. Se aplican desde el siguiente mensaje.

**Avatar.** Ocho caras: reposo, parpadeo, feliz, pensando, escuchando, alerta, triste, dormido. Chip se pone feliz si completas Las 3, triste a partir de las 20:00 si faltan, y se duerme tras 90 s sin actividad. Para añadir una cara nueva: un PNG en la carpeta del avatar y su nombre en `sprites` de `avatar.json`.

---

## Avatar 3D (VRM) — prueba inicial (19 dic)

Chip ahora dibuja un modelo 3D si existe el archivo `public/avatares/vtuber/modelo.vrm`; si no existe (o no hay WebGL) usa el robot de píxeles.

**El .vrm NO está en GitHub** (su licencia prohíbe redistribuirlo y el repo es público). Copia tu archivo en esa ruta con ese nombre exacto.

Pasos: `git pull`, `npm install` (hay librerías nuevas: three y @pixiv/three-vrm), copia el `.vrm` y reinicia `npm run tauri dev` (la ventana ahora mide 640×760).

**Memoria:** con Chip a la vista va a máxima calidad (texturas originales, 60 fps). Al esconderse (botón «Ocultar» del panel o a los 2 min sin usarlo) el 3D se descarga de memoria y se vuelve a cargar al reaparecer. Los minutos se cambian en Ajustes.

Los estados de Chip se convierten en expresiones del modelo (feliz, triste, sorprendida, relajada), parpadea, respira, mueve la boca al hablar y baja la cabeza al dormirse.

---

## Transcripción con Whisper (Groq) — opcional (19 dic)

La función `chip-chat` usa Whisper (modelo `whisper-large-v3-turbo` de Groq) para transcribir tu voz **si existe el secreto `GROQ_API_KEY`** en Supabase. Si no existe, o Groq falla, sigue usando Gemini como antes. Con Groq, Gemini solo recibe el texto.

Pasos: crear cuenta y clave en console.groq.com → en Supabase, Edge Functions → Secrets, añadir `GROQ_API_KEY` → volver a desplegar `chip-chat` con el código nuevo (`asistente/supabase/chip-chat-index.ts`).

Ojo: con esto tu audio se envía a Groq además de a Gemini.
