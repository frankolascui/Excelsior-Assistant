// Función de servidor de Chip (Supabase Edge Function, se ejecuta en Deno, no en tu PC).
//
// Para qué existe: la clave de Gemini es SECRETA. Si estuviera dentro del robot,
// cualquiera podría sacarla del .exe. Aquí vive como "secreto" de Supabase y el robot
// solo manda el mensaje. Además, solo responde a usuarios con sesión de Excelsior.

import { createClient } from "jsr:@supabase/supabase-js@2";

// Modelos de Gemini. Si Google cambia nombres, solo hay que tocar aquí.
const MODELOS = {
  chat: "gemini-3.1-flash-lite", // rápido y barato, para hablar
  coffee: "gemini-flash-latest", // algo más listo, para planificar el día
  respaldo: "gemini-2.5-flash", // por si los anteriores están saturados
};

// CORS: el robot es como una web en otro dominio; el navegador interno solo deja leer
// la respuesta si la función dice explícitamente "te dejo". Aceptamos cualquier cabecera
// que pida el cliente, para que una versión nueva de supabase-js no lo rompa.
let CORS: Record<string, string> = {};
function prepararCors(req: Request) {
  CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers":
      req.headers.get("Access-Control-Request-Headers") ?? "authorization, x-client-info, apikey, content-type",
  };
}

const responder = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...CORS, "Content-Type": "application/json" } });

type Mensaje = { rol: "usuario" | "chip"; texto: string };

Deno.serve(async (req) => {
  prepararCors(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    return await atender(req);
  } catch (e) {
    // Si algo explota, devolvemos el error CON las cabeceras CORS (si no, el robot solo ve "Failed to send").
    console.error(e);
    return responder({ error: `Error en la función: ${String(e)}` }, 500);
  }
});

async function atender(req: Request): Promise<Response> {
  // 1. ¿Quién llama? Comprobamos la sesión con el token que manda el robot.
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data } = await supabase.auth.getUser();
  const usuario = data.user;
  if (!usuario) return responder({ error: "Sin sesión" }, 401);

  // 2. Solo los emails de la lista pueden usar a Chip (así nadie te gasta la cuota).
  const permitidos = (Deno.env.get("CHIP_EMAILS") ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (permitidos.length > 0 && !permitidos.includes((usuario.email ?? "").toLowerCase())) {
    return responder({ error: "Esta cuenta no puede usar a Chip" }, 403);
  }

  // 3. Leemos y limitamos lo que llega (para que nadie mande textos gigantes).
  const { sistema, mensajes, modo, audio } = (await req.json()) as {
    sistema: string;
    mensajes: Mensaje[];
    modo?: "chat" | "coffee";
    audio?: { mime: string; data: string }; // mensaje de voz del último turno (WAV en base64)
  };
  if (typeof sistema !== "string" || !Array.isArray(mensajes) || mensajes.length === 0) {
    return responder({ error: "Petición mal formada" }, 400);
  }
  const recientes = mensajes.slice(-20).map((m) => ({
    role: m.rol === "chip" ? "model" : "user",
    parts: [{ text: String(m.texto).slice(0, 4000) }] as Array<Record<string, unknown>>,
  }));

  // Mensaje de voz: se adjunta al último turno. Gemini lo escucha, lo transcribe y contesta,
  // todo en una sola llamada. Limitamos el tamaño (≈ 25 s de audio) para proteger tu cuota.
  let conAudio = audio !== undefined;
  let transcripcionGroq: string | null = null; // si Whisper (Groq) transcribe, Gemini solo recibe texto
  if (conAudio) {
    if (audio.mime !== "audio/wav" || typeof audio.data !== "string" || audio.data.length > 1_500_000) {
      return responder({ error: "Audio no válido o demasiado largo" }, 400);
    }
    const ultimo = recientes[recientes.length - 1];
    // Opcional: Whisper en Groq transcribe mejor y más rápido. Solo si existe el secreto GROQ_API_KEY.
    const claveGroq = Deno.env.get("GROQ_API_KEY");
    if (claveGroq) {
      try {
        const bytes = Uint8Array.from(atob(audio.data), (c) => c.charCodeAt(0));
        const form = new FormData();
        form.append("file", new Blob([bytes], { type: "audio/wav" }), "voz.wav");
        form.append("model", "whisper-large-v3-turbo");
        form.append("language", "es");
        form.append("response_format", "json");
        form.append("temperature", "0");
        const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
          method: "POST",
          headers: { Authorization: `Bearer ${claveGroq}` },
          body: form,
        });
        if (r.ok) {
          transcripcionGroq = String((await r.json()).text ?? "").trim();
        } else {
          console.error("Groq", r.status, (await r.text()).slice(0, 300)); // si falla, seguimos con Gemini
        }
      } catch (e) {
        console.error("Groq", e);
      }
    }
    if (transcripcionGroq !== null) {
      if (!transcripcionGroq) return responder({ texto: "No te he entendido bien, ¿me lo repites?", transcripcion: "" });
      ultimo.parts = [{ text: transcripcionGroq.slice(0, 4000) }];
      conAudio = false;
    } else
    ultimo.parts = [
      {
        text:
          "Nicolas te habla por voz (audio adjunto). Devuelve un JSON con dos campos: " +
          '"transcripcion" (lo que ha dicho, literal) y "respuesta" (tu respuesta como Chip). ' +
          "Si no se entiende nada, deja la transcripción vacía y en la respuesta pídele que lo repita.",
      },
      { inlineData: { mimeType: "audio/wav", data: audio.data } },
    ];
  }

  // 4. Llamamos a Gemini con la clave secreta.
  // Usa una clave propia de Chip si existe; si no, la misma que Academy.
  const clave = Deno.env.get("CHIP_GEMINI_API_KEY") ?? Deno.env.get("GEMINI_API_KEY");
  if (!clave) return responder({ error: "Falta el secreto CHIP_GEMINI_API_KEY (o GEMINI_API_KEY) en Supabase" }, 500);
  // La voz usa el modelo más listo: entender español hablado es más difícil que leerlo.
  const preferido = modo === "coffee" || conAudio ? MODELOS.coffee : MODELOS.chat;
  // Si Google responde "mucha demanda" (503) o "demasiadas peticiones" (429), probamos el siguiente modelo.
  const candidatos = [preferido, ...[MODELOS.chat, MODELOS.coffee, MODELOS.respaldo].filter((m) => m !== preferido)];

  const cuerpo = JSON.stringify({
    systemInstruction: { parts: [{ text: sistema.slice(0, 30000) }] },
    contents: recientes,
    ...(conAudio && {
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: { transcripcion: { type: "STRING" }, respuesta: { type: "STRING" } },
          required: ["transcripcion", "respuesta"],
        },
      },
    }),
  });

  // ¿Es un fallo pasajero de Google (saturación, límite, caída breve)? Entonces merece la pena reintentar.
  // Miramos el código HTTP Y el texto, porque Google no siempre usa el mismo código para «mucha demanda».
  const pasajero = (estado: number, mensaje: string) =>
    [408, 429, 500, 502, 503, 504, 529].includes(estado) || /high demand|overloaded|unavailable|try again|quota/i.test(mensaje);

  // deno-lint-ignore no-explicit-any
  let json: any = null;
  let ultimoError = "Gemini ha fallado";
  let ultimoEstado = 502;
  // Dos rondas: recorremos los modelos y, si todos fallan por algo pasajero, esperamos 1,5 s y repetimos una vez.
  rondas: for (let ronda = 0; ronda < 2; ronda++) {
    for (const modelo of candidatos) {
      const respuesta = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": clave },
        body: cuerpo,
      });
      const datos = await respuesta.json().catch(() => null);
      if (respuesta.ok) {
        json = datos;
        break rondas;
      }
      ultimoError = datos?.error?.message ?? ultimoError;
      ultimoEstado = respuesta.status;
      // Un error nuestro (400, 403, 404…) no se arregla cambiando de modelo ni esperando.
      if (!pasajero(ultimoEstado, ultimoError)) break rondas;
    }
    if (ronda === 0) await new Promise((r) => setTimeout(r, 1500));
  }
  if (!json) {
    const ocupado = pasajero(ultimoEstado, ultimoError);
    return responder(
      {
        error: ocupado
          ? `Gemini está saturado ahora mismo (probé ${candidatos.length} modelos, dos veces). Espera un minuto y vuelve a intentarlo. [Google dijo ${ultimoEstado}: ${ultimoError}]`
          : `Gemini rechazó la petición (${ultimoEstado}): ${ultimoError}`,
      },
      ocupado ? 503 : 502,
    );
  }

  const texto = (json.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("").trim();
  if (conAudio) {
    try {
      // A veces el modelo envuelve el JSON en un bloque de código (```json ... ```): lo quitamos.
      const limpio = texto.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
      const { transcripcion, respuesta } = JSON.parse(limpio);
      return responder({ texto: String(respuesta || "…"), transcripcion: String(transcripcion ?? "") });
    } catch {
      return responder({ texto: texto || "…", transcripcion: "" }); // Gemini no devolvió JSON: usamos el texto tal cual
    }
  }
  return responder(transcripcionGroq !== null ? { texto: texto || "…", transcripcion: transcripcionGroq } : { texto: texto || "…" });
}
