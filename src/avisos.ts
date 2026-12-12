// Avisos de Windows (las notificaciones de la esquina) para los recordatorios.
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import type { Recordatorio } from "./excelsior/partida";

const CLAVE = "recordatorios-avisados";

// Cada aviso se identifica por id + día + hora: si cambias la hora en la web, vuelve a avisar.
export const claveAviso = (r: Recordatorio) => `${r.id}@${r.day}T${r.time}`;

/** Los avisos ya dados se guardan para no repetirlos al reiniciar el robot. */
export function yaAvisado(r: Recordatorio): boolean {
  return leer().includes(claveAviso(r));
}

export function marcarAvisado(r: Recordatorio) {
  const lista = [...leer(), claveAviso(r)].slice(-200); // guarda solo los 200 últimos
  localStorage.setItem(CLAVE, JSON.stringify(lista));
}

function leer(): string[] {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? "[]");
  } catch {
    return [];
  }
}

export async function notificar(nombre: string, r: Recordatorio) {
  let permiso = await isPermissionGranted();
  if (!permiso) permiso = (await requestPermission()) === "granted";
  if (permiso) sendNotification({ title: `${nombre} te recuerda`, body: r.title });
}
