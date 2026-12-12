// Conexión con Supabase: iniciar sesión y leer tu partida de Excelsior.
import { createClient, type Session } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";
import type { Partida } from "./partida";

// Un único cliente para toda la app. Guarda la sesión en el almacenamiento
// de la propia ventana del robot, así no tienes que entrar cada vez.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ---------- Iniciar sesión (email + código, igual que la web) ----------

export async function enviarCodigo(email: string): Promise<string | null> {
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    // false: desde el robot no se crean cuentas nuevas, solo se entra en la tuya.
    options: { shouldCreateUser: false },
  });
  return error ? traducir(error.message) : null; // null = todo bien
}

export async function verificarCodigo(email: string, codigo: string): Promise<string | null> {
  const { error } = await supabase.auth.verifyOtp({
    email: email.trim(),
    token: codigo.trim(),
    type: "email",
  });
  return error ? traducir(error.message) : null;
}

export async function cerrarSesion() {
  await supabase.auth.signOut();
}

function traducir(mensaje: string): string {
  if (/rate|too many|seconds/i.test(mensaje)) return "Demasiados códigos seguidos. Espera un poco.";
  if (/expired|invalid|token|otp/i.test(mensaje)) return "Código incorrecto o caducado.";
  if (/signups? not allowed|not found|user/i.test(mensaje)) return "No hay ninguna cuenta de Excelsior con ese email.";
  if (/fetch|network/i.test(mensaje)) return "Sin conexión con el servidor.";
  return `Algo ha fallado (${mensaje})`;
}

// ---------- Leer la partida ----------
// La web guarda TODA tu partida como un JSON en la tabla `saves` (una fila por usuario).
// El robot solo la LEE: así nunca puede estropear nada de lo que haces en la web.

export async function leerPartida(session: Session): Promise<Partida | null> {
  const { data, error } = await supabase
    .from("saves")
    .select("state")
    .eq("user_id", session.user.id)
    .maybeSingle();
  if (error) throw error;
  return (data?.state as Partida) ?? null;
}

// ---------- Enterarse al momento de los cambios ----------
// Cuando la web guarda, avisa por un canal "Broadcast" cuyo nombre sale de tu id y tu email.
// El robot escucha ese mismo canal: si la web guarda, el robot vuelve a leer.

async function nombreCanal(userId: string, email: string): Promise<string> {
  const bytes = new TextEncoder().encode(`excelsior:${userId}:${email.toLowerCase()}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hex = Array.from(hash.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
  return "save-" + hex;
}

/** Llama a `alCambiar` cada vez que la web guarda. Devuelve una función para dejar de escuchar. */
export async function escucharCambios(session: Session, alCambiar: () => void): Promise<() => void> {
  const email = session.user.email;
  if (!email) return () => {};
  const canal = supabase
    .channel(await nombreCanal(session.user.id, email), { config: { broadcast: { self: false } } })
    .on("broadcast", { event: "saved" }, () => alCambiar())
    .subscribe();
  return () => void supabase.removeChannel(canal);
}
