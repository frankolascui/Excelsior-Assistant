// Hook de React que junta todo: sesión, partida y recarga automática.
import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { escucharCambios, leerPartida, supabase } from "./cliente";
import type { Partida } from "./partida";

const CINCO_MINUTOS = 5 * 60 * 1000;

export function useExcelsior() {
  const [session, setSession] = useState<Session | null>(null);
  const [cargandoSesion, setCargandoSesion] = useState(true);
  const [partida, setPartida] = useState<Partida | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 1. Al arrancar, recupera la sesión guardada y escucha si entras o sales.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setCargandoSesion(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_evento, nueva) => setSession(nueva));
    return () => data.subscription.unsubscribe();
  }, []);

  // 2. Función para (re)leer la partida.
  const recargar = useCallback(async () => {
    if (!session) return;
    try {
      setPartida(await leerPartida(session));
      setError(null);
    } catch (e) {
      setError("No he podido leer tu partida.");
      console.error(e);
    }
  }, [session]);

  // 3. Con sesión: lee ya, escucha los avisos de la web y, por si acaso, relee cada 5 minutos.
  useEffect(() => {
    if (!session) {
      setPartida(null);
      return;
    }
    recargar();
    let dejarDeEscuchar = () => {};
    escucharCambios(session, recargar).then((fn) => (dejarDeEscuchar = fn));
    const intervalo = window.setInterval(recargar, CINCO_MINUTOS);
    return () => {
      dejarDeEscuchar();
      window.clearInterval(intervalo);
    };
  }, [session, recargar]);

  return { session, cargandoSesion, partida, error, recargar };
}
