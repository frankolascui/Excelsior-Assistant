// Habla con la función de servidor "chip-chat" (que es quien llama a Gemini).
import { supabase } from "../excelsior/cliente";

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
    // Intentamos leer el mensaje de error que devolvió la función.
    let detalle = error.message;
    try {
      const cuerpo = await (error as { context?: Response }).context?.json();
      if (cuerpo?.error) detalle = cuerpo.error;
    } catch {
      /* sin detalle */
    }
    if (error.name === "FunctionsFetchError") {
      detalle = "no llego a la función chip-chat. Comprueba en Supabase que se llama exactamente así y que está desplegada.";
    }
    throw new Error(detalle);
  }
  return data as Respuesta;
}
