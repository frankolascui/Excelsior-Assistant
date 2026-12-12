// Cambia el tamaño de la ventana al abrir o cerrar el panel,
// sin que el robot se mueva de donde lo dejaste.
import { getCurrentWindow, LogicalPosition, LogicalSize } from "@tauri-apps/api/window";

export const CERRADO = { ancho: 200, alto: 170 }; // solo el robot
export const ABIERTO = { ancho: 320, alto: 470 }; // robot + panel encima

export async function ajustarVentana(abierto: boolean) {
  const ventana = getCurrentWindow();
  const escala = await ventana.scaleFactor(); // p. ej. 1.25 si Windows tiene zoom del 125 %
  const pos = (await ventana.outerPosition()).toLogical(escala);

  const antes = abierto ? CERRADO : ABIERTO;
  const despues = abierto ? ABIERTO : CERRADO;

  // El robot está abajo y centrado: si la ventana crece, la movemos hacia arriba
  // y hacia la izquierda lo mismo que crece, para que el robot no se desplace.
  const x = pos.x - (despues.ancho - antes.ancho) / 2;
  const y = Math.max(0, pos.y - (despues.alto - antes.alto)); // sin salirse por arriba

  await ventana.setPosition(new LogicalPosition(x, y));
  await ventana.setSize(new LogicalSize(despues.ancho, despues.alto));
}
