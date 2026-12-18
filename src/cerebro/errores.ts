// Saca el mensaje de error de una respuesta fallida de la función de servidor.
// `supabase.functions.invoke` solo dice «Edge Function returned a non-2xx status code»;
// el motivo de verdad viene dentro de la respuesta (`context`), que puede ser:
//   · un JSON nuestro:        {"error": "..."}
//   · un JSON de Supabase:    {"code": "...", "message": "..."}
//   · texto suelto (p. ej. un fallo al arrancar la función).

export async function detalleDeError(contexto: unknown): Promise<string | null> {
  if (!(contexto instanceof Response)) return null;
  let texto = "";
  try {
    texto = await contexto.text();
  } catch {
    return `código ${contexto.status}`;
  }
  let motivo = texto.trim();
  try {
    const json = JSON.parse(texto);
    motivo = String(json?.error ?? json?.message ?? json?.msg ?? motivo);
  } catch {
    /* no era JSON: usamos el texto tal cual */
  }
  return `código ${contexto.status}${motivo ? `: ${motivo.slice(0, 300)}` : ""}`;
}
