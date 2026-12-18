// Construye el "mensaje de sistema" para Gemini: quién es Chip y qué sabe de tu día.
// La IA no ve tu partida entera: solo este resumen en texto (más barato y más privado).
import type { Avatar } from "../avatar";
import { textoPersonalidad } from "./personalidad";
import { claveDia, lasTresDeHoy, type Partida } from "../excelsior/partida";
import { ocurreEl } from "./agenda";

const DIAS_A_MIRAR = 7;

function sumarDias(fecha: Date, n: number): Date {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + n, 12);
}

export function construirContexto(avatar: Avatar, partida: Partida | null, ahora: Date): string {
  const lineas: string[] = [];
  const fecha = ahora.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const hora = ahora.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

  lineas.push(textoPersonalidad(avatar));
  lineas.push(
    "Reglas: responde siempre en español, en 1-4 frases cortas salvo que te pidan más (tus respuestas se leen en voz alta). " +
      "No inventes tareas ni eventos: usa solo los datos de abajo. Si algo no está, dilo.",
  );
  lineas.push(`Ahora es ${fecha}, ${hora}.`);

  if (!partida) {
    lineas.push("No tienes acceso a sus datos de Excelsior ahora mismo.");
    return lineas.join("\n");
  }

  // Las 3 de hoy
  const tres = lasTresDeHoy(partida, ahora);
  lineas.push("\n## Las 3 de hoy (prioridades que eligió en Excelsior)");
  lineas.push(tres.length ? tres.map((m) => `- [${m.completedAt ? "hecha" : "pendiente"}] ${m.title}`).join("\n") : "- No ha elegido ninguna hoy.");

  // Agenda de los próximos días (con repeticiones)
  lineas.push(`\n## Agenda de los próximos ${DIAS_A_MIRAR} días`);
  for (let i = 0; i < DIAS_A_MIRAR; i++) {
    const dia = claveDia(sumarDias(ahora, i));
    const eventos = (partida.events ?? [])
      .filter((e) => ocurreEl(e, dia))
      .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
    if (eventos.length) {
      lineas.push(`${dia}: ` + eventos.map((e) => `${e.time ?? "todo el día"}${e.end ? "-" + e.end : ""} ${e.title} (${e.kind})`).join("; "));
    }
  }

  // Recordatorios pendientes
  const hoy = claveDia(ahora);
  const limite = claveDia(sumarDias(ahora, DIAS_A_MIRAR));
  const recordatorios = (partida.reminders ?? []).filter((r) => !r.doneAt && (!r.day || r.day <= limite));
  lineas.push("\n## Recordatorios pendientes");
  lineas.push(
    recordatorios.length
      ? recordatorios
          .map((r) => `- ${r.day ? (r.day < hoy ? `atrasado (${r.day})` : r.day) : "cuando pueda"}${r.time ? " " + r.time : ""}: ${r.title}`)
          .join("\n")
      : "- Ninguno.",
  );

  // Misiones pendientes: primero las que tienen fecha límite, luego por impacto
  const peso = { alto: 0, medio: 1, bajo: 2 } as const;
  const pendientes = partida.quests
    .filter((q) => !q.completedAt && !q.parentId)
    .sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") || peso[a.impact ?? "medio"] - peso[b.impact ?? "medio"])
    .slice(0, 25);
  lineas.push("\n## Misiones pendientes (máx. 25)");
  lineas.push(
    pendientes.length
      ? pendientes.map((q) => `- ${q.title}${q.impact ? ` [impacto ${q.impact}]` : ""}${q.deadline ? ` (límite ${q.deadline})` : ""}`).join("\n")
      : "- Ninguna.",
  );

  return lineas.join("\n");
}

/** Lo que se le pide a Chip cuando dices "Coffee Time". */
export const PETICION_COFFEE_TIME =
  "Coffee Time. Hazme un briefing breve: 1) lo más relevante de mi semana según la agenda, 2) qué recordatorios no debo olvidar, " +
  "3) un plan concreto para hoy en 3-5 pasos con horas aproximadas, empezando por Las 3 de hoy si las tengo. " +
  "Si no he elegido Las 3 de hoy, propónmelas entre mis misiones. Máximo 10 frases.";

export const esCoffeeTime = (texto: string) => /coffee\s*time/i.test(texto);
