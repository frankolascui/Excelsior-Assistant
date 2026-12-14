// Solo la parte de la partida de Excelsior que el robot necesita.
// (Los tipos completos están en src/types.ts del repo de Excelsior.)

export type Mision = {
  id: string;
  title: string;
  completedAt: number | null;
  parentId?: string; // si es submisión
  deadline?: string; // "AAAA-MM-DD"
  impact?: "alto" | "medio" | "bajo";
};

export type Evento = {
  id: string;
  title: string;
  day: string; // primer día
  time?: string;
  end?: string;
  kind: string;
  repeat?: "daily" | "weekdays" | "weekly" | "custom";
  rule?: { every: number; unit: "day" | "week" | "month"; days?: number[] };
  until?: string;
  skip?: string[];
};

export type Recordatorio = {
  id: string;
  title: string;
  day?: string; // "AAAA-MM-DD"; sin día = "cuando puedas"
  time?: string; // "HH:MM"
  doneAt?: number; // si existe, ya está hecho
};

export type Partida = {
  quests: Mision[];
  priorities?: { day: string; ids: string[] }[]; // Las 3 de hoy, por día
  reminders?: Recordatorio[];
  events?: Evento[];
};

/** "AAAA-MM-DD" del día local, igual que `dayKey` de Excelsior. */
export function claveDia(fecha: Date): string {
  const m = String(fecha.getMonth() + 1).padStart(2, "0");
  const d = String(fecha.getDate()).padStart(2, "0");
  return `${fecha.getFullYear()}-${m}-${d}`;
}

/** Las 3 de hoy, en el orden en que las elegiste. Ignora misiones borradas. */
export function lasTresDeHoy(partida: Partida, ahora: Date): Mision[] {
  const ids = partida.priorities?.find((p) => p.day === claveDia(ahora))?.ids ?? [];
  return ids
    .map((id) => partida.quests.find((q) => q.id === id))
    .filter((q): q is Mision => q !== undefined);
}

/** Momento exacto de un recordatorio con día y hora (o null si le falta alguno). */
export function momento(r: Recordatorio): Date | null {
  if (!r.day || !r.time) return null;
  return new Date(`${r.day}T${r.time}:00`); // sin "Z" = hora local
}

/** Recordatorios pendientes de hoy, ordenados: primero los que tienen hora. */
export function recordatoriosDeHoy(partida: Partida, ahora: Date): Recordatorio[] {
  const hoy = claveDia(ahora);
  return (partida.reminders ?? [])
    .filter((r) => !r.doneAt && r.day === hoy)
    .sort((a, b) => (a.time ?? "99:99").localeCompare(b.time ?? "99:99"));
}

/** El próximo recordatorio con hora que aún no ha llegado. */
export function proximoRecordatorio(partida: Partida, ahora: Date): Recordatorio | null {
  const futuros = (partida.reminders ?? [])
    .filter((r) => !r.doneAt)
    .map((r) => ({ r, cuando: momento(r) }))
    .filter((x) => x.cuando !== null && x.cuando > ahora)
    .sort((a, b) => a.cuando!.getTime() - b.cuando!.getTime());
  return futuros[0]?.r ?? null;
}

/** Recordatorios cuya hora ya ha pasado hoy y siguen sin hacer. */
export function recordatoriosVencidos(partida: Partida, ahora: Date): Recordatorio[] {
  const hoy = claveDia(ahora);
  return (partida.reminders ?? []).filter((r) => {
    const cuando = momento(r);
    return !r.doneAt && r.day === hoy && cuando !== null && cuando <= ahora;
  });
}
