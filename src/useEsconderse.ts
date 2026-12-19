// Esconder a Chip cuando no lo usas, y recordar cuánto tiempo esperar.
//
// Esconderse = ocultar la ventana (el programa sigue vivo: el icono junto al reloj, los
// recordatorios y el atajo de teclado siguen funcionando). Reaparece cuando:
//   · vence un recordatorio, · pulsas Ctrl+Alt+C, · haces clic en el icono de la bandeja.
import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

const CLAVE = "chip-esconderse-min";
export const OPCIONES_MINUTOS = [0, 1, 2, 5, 15, 30]; // 0 = nunca

export function leerMinutos(): number {
  const guardado = localStorage.getItem(CLAVE);
  return guardado === null ? 2 : Number(guardado); // por defecto, 2 minutos
}

/**
 * `ocupado`: algo está pasando (panel abierto, hablando, escuchando, aviso pendiente) → no esconder.
 * Devuelve los minutos elegidos, cómo cambiarlos y `actividad` (para reiniciar la cuenta atrás desde fuera).
 */
export function useEsconderse(ocupado: boolean) {
  const [minutos, setMinutosEstado] = useState(leerMinutos);
  const [oculto, setOculto] = useState(false); // la ventana está escondida: App descarga el 3D para liberar memoria
  const [actividad, setActividad] = useState(0); // sube con cada gesto tuyo; reinicia el reloj

  const marcarActividad = useCallback(() => setActividad((n) => n + 1), []);

  const setMinutos = (m: number) => {
    localStorage.setItem(CLAVE, String(m));
    setMinutosEstado(m);
  };

  // Cualquier clic en la ventana cuenta como actividad.
  useEffect(() => {
    window.addEventListener("mousedown", marcarActividad);
    return () => window.removeEventListener("mousedown", marcarActividad);
  }, [marcarActividad]);

  // Rust avisa con "mostrado" cada vez que reaparece la ventana (bandeja, atajo…): reiniciamos la cuenta.
  useEffect(() => {
    const promesa = listen("mostrado", () => {
      setOculto(false);
      marcarActividad();
    });
    return () => void promesa.then((quitar) => quitar());
  }, [marcarActividad]);

  // La cuenta atrás: si no estás haciendo nada durante `minutos`, se oculta.
  useEffect(() => {
    if (ocupado || minutos === 0) return;
    const id = window.setTimeout(() => {
      setOculto(true);
      void getCurrentWindow().hide();
    }, minutos * 60_000);
    return () => window.clearTimeout(id); // cualquier cambio (actividad, ocupado…) cancela y reinicia
  }, [ocupado, minutos, actividad]);

  /** Botón «Ocultar»: esconde ya, sin esperar la cuenta atrás. */
  const esconderAhora = useCallback(() => {
    setOculto(true);
    void getCurrentWindow().hide();
  }, []);

  return { minutos, setMinutos, marcarActividad, actividad, oculto, esconderAhora };
}

/** Muestra la ventana (si estaba escondida) y le da el foco. */
export async function mostrarVentana() {
  const ventana = getCurrentWindow();
  await ventana.show();
  await ventana.setFocus();
}
