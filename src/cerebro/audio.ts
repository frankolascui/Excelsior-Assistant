// Grabar tu voz y convertirla en un WAV pequeño para mandárselo a Gemini.
//
// ¿Por qué WAV y no el formato por defecto del navegador (webm)? Porque la lista oficial de
// formatos de audio que acepta Gemini incluye WAV y no webm. Grabamos el sonido "en crudo"
// (números) y nosotros mismos lo empaquetamos como WAV de 16 kHz, mono, 16 bits.
//
// Las funciones de arriba son PURAS (solo calculan, no tocan el micrófono), así se pueden probar.

export const FRECUENCIA = 16_000; // muestras por segundo: suficiente para voz
export const UMBRAL_MINIMO = 0.006; // por debajo de esto, nunca se considera voz (micrófonos muy flojos)
export const CALIBRACION_MS = 400; // al empezar, escuchamos 0,4 s de "ruido de fondo" para calibrar

/**
 * Volumen a partir del cual consideramos que hablas: 3 veces el ruido de fondo medido,
 * pero nunca menos del mínimo. Así funciona igual con un micro flojo en una habitación
 * silenciosa que con uno potente en una habitación con ruido.
 */
export function umbralAdaptativo(ruidoDeFondo: number): number {
  return Math.max(UMBRAL_MINIMO, ruidoDeFondo * 3);
}

/** Traduce los errores del navegador a algo que se entienda. */
export function explicarErrorMicro(e: unknown): string {
  const nombre = (e as { name?: string })?.name;
  if (nombre === "NotAllowedError" || nombre === "SecurityError")
    return "Sin permiso para el micrófono. En Windows: Configuración, Privacidad y seguridad, Micrófono: activa «Permitir que las aplicaciones de escritorio accedan al micrófono».";
  if (nombre === "NotFoundError" || nombre === "OverconstrainedError")
    return "Windows no encuentra ningún micrófono. Comprueba que está conectado y que es el dispositivo de entrada predeterminado (Configuración, Sistema, Sonido, Entrada).";
  if (nombre === "NotReadableError" || nombre === "AbortError")
    return "El micrófono está ocupado por otra aplicación (Discord, Teams, el navegador…) o no responde. Ciérrala e inténtalo de nuevo.";
  return `Fallo del micrófono (${nombre ?? String(e)}).`;
}
export const SILENCIO_FINAL_MS = 1_300; // tras hablar, este silencio = has terminado
export const ESPERA_INICIO_MS = 6_000; // si en 6 s no dices nada, cancelamos
export const MAXIMO_MS = 25_000; // tope de grabación

/** Volumen de un trozo de sonido (raíz de la media de cuadrados, "RMS"). */
export function volumen(muestras: Float32Array): number {
  if (muestras.length === 0) return 0;
  let suma = 0;
  for (let i = 0; i < muestras.length; i++) suma += muestras[i] * muestras[i];
  return Math.sqrt(suma / muestras.length);
}

/**
 * Sube el volumen de la grabación si ha quedado muy baja (hasta 20 veces), para que el pico más alto
 * llegue a 0,9. Un micrófono flojo da un audio casi inaudible y Gemini responde «no se entiende».
 * Si la grabación ya suena fuerte, no se toca.
 */
export function normalizar(trozos: Float32Array[]): Float32Array[] {
  let pico = 0;
  for (const t of trozos) for (let i = 0; i < t.length; i++) pico = Math.max(pico, Math.abs(t[i]));
  if (pico === 0 || pico >= 0.5) return trozos;
  const ganancia = Math.min(20, 0.9 / pico);
  return trozos.map((t) => t.map((m) => m * ganancia));
}

/** Junta los trozos grabados y los empaqueta como archivo WAV (16 bits, mono). */
export function codificarWav(trozos: Float32Array[], frecuencia: number): Uint8Array {
  const total = trozos.reduce((n, t) => n + t.length, 0);
  const bytes = new Uint8Array(44 + total * 2);
  const vista = new DataView(bytes.buffer);
  const texto = (pos: number, s: string) => [...s].forEach((c, i) => vista.setUint8(pos + i, c.charCodeAt(0)));

  // Cabecera de 44 bytes que describe el audio.
  texto(0, "RIFF");
  vista.setUint32(4, 36 + total * 2, true);
  texto(8, "WAVE");
  texto(12, "fmt ");
  vista.setUint32(16, 16, true); // tamaño de este bloque
  vista.setUint16(20, 1, true); // 1 = PCM sin comprimir
  vista.setUint16(22, 1, true); // 1 canal (mono)
  vista.setUint32(24, frecuencia, true);
  vista.setUint32(28, frecuencia * 2, true); // bytes por segundo
  vista.setUint16(32, 2, true); // bytes por muestra
  vista.setUint16(34, 16, true); // bits por muestra
  texto(36, "data");
  vista.setUint32(40, total * 2, true);

  // Cada muestra pasa de decimal (-1 a 1) a entero de 16 bits (-32768 a 32767).
  let pos = 44;
  for (const trozo of trozos) {
    for (let i = 0; i < trozo.length; i++) {
      const m = Math.max(-1, Math.min(1, trozo[i]));
      vista.setInt16(pos, m < 0 ? m * 0x8000 : m * 0x7fff, true);
      pos += 2;
    }
  }
  return bytes;
}

export function aBase64(bytes: Uint8Array): string {
  let binario = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binario);
}

// ---------- A partir de aquí se usa el micrófono (no se puede probar sin uno) ----------

export type Grabacion = {
  /** Resuelve con el WAV en base64, o null si no dijiste nada. */
  resultado: Promise<string | null>;
  /** Para la grabación ya (por ejemplo si pulsas el botón otra vez). */
  parar: () => void;
};

/**
 * Graba hasta que dejas de hablar. `alNivel` recibe el volumen (0-1) para animar la interfaz.
 * Lanza un error si no hay micrófono o Windows/el usuario no da permiso.
 */
export async function grabarVoz(alNivel?: (nivel: number) => void): Promise<Grabacion> {
  const flujo = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
  });
  const contexto = new AudioContext({ sampleRate: FRECUENCIA });
  // Si Chip se activó con el atajo de teclado (sin un clic tuyo en la ventana), el navegador puede
  // dejar el audio "en pausa" y no llegaría ni un solo sonido. Lo despertamos a mano.
  if (contexto.state === "suspended") await contexto.resume();
  const fuente = contexto.createMediaStreamSource(flujo);
  // ScriptProcessor está "obsoleto" pero funciona en WebView2 y es mucho más simple que un AudioWorklet.
  const procesador = contexto.createScriptProcessor(4096, 1, 1);
  const silenciador = contexto.createGain();
  silenciador.gain.value = 0; // el procesador necesita salida, pero no queremos oírnos
  fuente.connect(procesador);
  procesador.connect(silenciador);
  silenciador.connect(contexto.destination);

  const trozos: Float32Array[] = [];
  let hablaste = false;
  let ultimaVoz = 0;
  let ruido = 0; // volumen máximo oído durante la calibración
  let umbral = UMBRAL_MINIMO;
  const inicio = performance.now();
  let terminar!: (wav: string | null) => void;
  const resultado = new Promise<string | null>((r) => (terminar = r));
  let cerrado = false;

  const cerrar = (valido: boolean) => {
    if (cerrado) return;
    cerrado = true;
    procesador.disconnect();
    fuente.disconnect();
    flujo.getTracks().forEach((t) => t.stop()); // apaga el micrófono (se va la luz de "grabando")
    void contexto.close();
    alNivel?.(0);
    terminar(valido && hablaste ? aBase64(codificarWav(normalizar(trozos), FRECUENCIA)) : null);
  };

  procesador.onaudioprocess = (e) => {
    const datos = new Float32Array(e.inputBuffer.getChannelData(0)); // copia: el navegador reutiliza el buffer
    const ahora = performance.now();
    const nivel = volumen(datos);
    alNivel?.(nivel);

    // Durante los primeros 0,4 s no decidimos nada: solo medimos el ruido de fondo.
    if (ahora - inicio < CALIBRACION_MS) {
      ruido = Math.max(ruido, nivel);
      umbral = umbralAdaptativo(ruido);
      return;
    }

    if (nivel > umbral) {
      hablaste = true;
      ultimaVoz = ahora;
    }
    if (hablaste) trozos.push(datos); // solo guardamos desde que empiezas a hablar
    else if (trozos.length < 3) trozos.push(datos); // y un poquito antes, para no cortar la primera sílaba
    else {
      trozos.shift();
      trozos.push(datos);
    }

    if (!hablaste && ahora - inicio > ESPERA_INICIO_MS) cerrar(false);
    else if (hablaste && ahora - ultimaVoz > SILENCIO_FINAL_MS) cerrar(true);
    else if (ahora - inicio > MAXIMO_MS) cerrar(true);
  };

  return { resultado, parar: () => cerrar(true) };
}
