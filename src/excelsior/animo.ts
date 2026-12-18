// El «ánimo» de Chip según cómo va tu día. Solo decide la cara cuando no está pasando nada más.
import { lasTresDeHoy, type Partida } from "./partida";

export type Animo = "feliz" | "triste" | null;

/**
 * · Las 3 de hoy hechas → feliz.
 * · A partir de las 20:00 con alguna de Las 3 sin hacer → triste (un aviso visual, sin insistir con palabras).
 * · Si no, sin ánimo especial.
 */
export function animoDelDia(partida: Partida | null, ahora: Date): Animo {
  if (!partida) return null;
  const tres = lasTresDeHoy(partida, ahora);
  if (tres.length === 0) return null;
  if (tres.every((m) => m.completedAt)) return "feliz";
  if (ahora.getHours() >= 20) return "triste";
  return null;
}
