// La personalidad que recibe Gemini = quién es el avatar (fijo) + el estilo que elijas + tus notas.
// Tu elección y tus notas se guardan en este PC (localStorage), no en Excelsior.
import type { Avatar } from "../avatar";

const CLAVE_ESTILO = "chip-estilo";
const CLAVE_NOTAS = "chip-notas";
export const MAX_NOTAS = 600; // para no comerte la cuota con textos enormes

export const leerEstilo = (avatar: Avatar): string => {
  const guardado = localStorage.getItem(CLAVE_ESTILO);
  return avatar.estilos.some((e) => e.id === guardado) ? (guardado as string) : (avatar.estilos[0]?.id ?? "");
};
export const guardarEstilo = (id: string) => localStorage.setItem(CLAVE_ESTILO, id);

export const leerNotas = (): string => localStorage.getItem(CLAVE_NOTAS) ?? "";
export const guardarNotas = (texto: string) => localStorage.setItem(CLAVE_NOTAS, texto.slice(0, MAX_NOTAS));

/** El texto completo de personalidad que se le manda a Gemini. */
export function textoPersonalidad(avatar: Avatar, estiloId = leerEstilo(avatar), notas = leerNotas()): string {
  const partes = [avatar.personalidad];
  const estilo = avatar.estilos.find((e) => e.id === estiloId);
  if (estilo) partes.push(estilo.texto);
  const limpias = notas.trim().slice(0, MAX_NOTAS);
  if (limpias) partes.push(`Notas de Nicolas sobre cómo quiere que seas (tienen prioridad sobre lo anterior): ${limpias}`);
  return partes.join("\n");
}
