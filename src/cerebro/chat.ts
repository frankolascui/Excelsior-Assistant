// Habla con la función de servidor "chip-chat" (que es quien llama a Gemini).
import { supabase } from "../excelsior/cliente";
import { detalleDeError } from "./errores";

export type Mensaje = { rol: "usuario" | "chip"; texto: string };

export type Audio = { mime: "audio/wav"; data: string }; // WAV en base64

export type Respuesta = { texto: string; transcripcion?: string };

/** Si se manda `audio`, se adjunta al ÚLTIMO mensaje y Gemini devuelve también lo que ha entendido. */
export async function preguntar(
  sistema: string,
  mensajes: Mensaje[],
  modo: "chat" | "coffee",
  audio?: Audio,
): Promise<Respuesta> {
  // `functions.invoke` añade solo tu sesión (el token) a la petición.
  const { data, error } = await supabase.functions.invoke("chip-chat", {
    body: { sistema, mensajes, modo, audio },
  });
  if (error) {
    // Intentamos leer el motivo de verdad, que viene dentro de la respuesta (ver errores.ts).
    let detalle = error.message;
    const real = await detalleDeError((error as { context?: unknown }).context);
    if (real) detalle = real;
    if (error.name === "FunctionsFetchError") {
      detalle = "no llego a la función chip-chat. Comprueba en Supabase que se llama exactamente así y que está desplegada.";
    }
    throw new Error(detalle);
  }
  return data as Respuesta;
}
