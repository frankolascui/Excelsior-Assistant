// La ventana del robot ahora tiene SIEMPRE el mismo tamaño (cabe el robot y el bocadillo).
// Antes la agrandábamos al abrir el bocadillo, pero Windows mueve y redimensiona en dos pasos
// y el robot daba un salto. Ahora no se mueve nada.
//
// Problema nuevo: la parte transparente de la ventana taparía los clics a lo que hay detrás.
// Solución: 20 veces por segundo miramos dónde está el ratón. Si está encima del robot
// o del bocadillo, la ventana acepta clics; si no, los deja pasar a lo que hay debajo.
import { cursorPosition, getCurrentWindow } from "@tauri-apps/api/window";

export function activarClicsAtravesables(): () => void {
  const ventana = getCurrentWindow();
  let ignorando: boolean | null = null; // último estado aplicado (para no repetir llamadas)

  const id = window.setInterval(async () => {
    try {
      const [raton, pos, escala] = await Promise.all([
        cursorPosition(), // posición del ratón en la pantalla (píxeles físicos)
        ventana.outerPosition(), // esquina de la ventana (píxeles físicos)
        ventana.scaleFactor(), // zoom de Windows: 1, 1.25, 1.5…
      ]);
      // Pasamos el ratón a coordenadas dentro de la página.
      const x = (raton.x - pos.x) / escala;
      const y = (raton.y - pos.y) / escala;
      const elemento = document.elementFromPoint(x, y);
      const encima = elemento?.closest(".personaje, .panel") != null;

      const ignorar = !encima;
      if (ignorar !== ignorando) {
        ignorando = ignorar;
        await ventana.setIgnoreCursorEvents(ignorar);
      }
    } catch {
      // Si falla una vuelta, no pasa nada: lo intentamos en la siguiente.
    }
  }, 50);

  return () => window.clearInterval(id);
}
