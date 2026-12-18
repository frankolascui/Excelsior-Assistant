// ¿Cae un evento del calendario de Excelsior en un día concreto?
// Copia de `occursOn` (src/life.ts del repo de Excelsior), para contar bien las repeticiones.
import type { Evento } from "../excelsior/partida";

const diaSemana = (d: string) => new Date(`${d}T12:00:00`).getDay(); // 0 = domingo
const ms = (d: string) => new Date(`${d}T12:00:00`).getTime();
const DIA = 86_400_000;

export function ocurreEl(e: Evento, dia: string): boolean {
  if (dia === e.day) return !e.skip?.includes(dia);
  if (!e.repeat || dia < e.day || e.skip?.includes(dia) || (e.until && dia > e.until)) return false;
  if (e.repeat === "daily") return true;
  if (e.repeat === "weekdays") return diaSemana(dia) >= 1 && diaSemana(dia) <= 5;
  if (e.repeat === "custom") {
    const unidad = e.rule?.unit ?? "week";
    const cada = Math.max(1, Math.round(e.rule?.every ?? 1));
    const dias = Math.round((ms(dia) - ms(e.day)) / DIA);
    if (unidad === "day") return dias % cada === 0;
    if (unidad === "month") {
      const [y0, m0, d0] = e.day.split("-").map(Number);
      const [y, m, d] = dia.split("-").map(Number);
      return d === d0 && ((y - y0) * 12 + m - m0) % cada === 0;
    }
    const diasSemana = e.rule?.days?.length ? e.rule.days : [diaSemana(e.day)];
    const lunes = (d: string) => ms(d) - ((diaSemana(d) + 6) % 7) * DIA;
    const semanas = Math.round((lunes(dia) - lunes(e.day)) / (7 * DIA));
    return semanas % cada === 0 && diasSemana.includes(diaSemana(dia));
  }
  return diaSemana(dia) === diaSemana(e.day); // weekly
}

/** Los eventos que caen en un día, ordenados por hora (los de «todo el día» primero). */
export function eventosDeDia(eventos: Evento[] | undefined, dia: string): Evento[] {
  return (eventos ?? []).filter((e) => ocurreEl(e, dia)).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
}
