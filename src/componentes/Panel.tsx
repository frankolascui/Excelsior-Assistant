// Pestaña «Hoy»: un vistazo a tu día, leído de Excelsior (solo lectura).
import type { Partida, Recordatorio } from "../excelsior/partida";
import { claveDia, lasTresDeHoy, momento, recordatoriosDeHoy, proximoRecordatorio } from "../excelsior/partida";
import { eventosDeDia } from "../cerebro/agenda";

type Props = {
  partida: Partida | null;
  error: string | null;
  ahora: Date;
  alertas: Recordatorio[];
  alEntendido: () => void;
  alRecargar: () => void;
};

export function Panel({ partida, error, ahora, alertas, alEntendido, alRecargar }: Props) {
  if (error) return <p className="error">{error}</p>;
  if (!partida) return <p className="suave">Leyendo tu partida…</p>;

  const hoy = claveDia(ahora);
  const horaActual = `${String(ahora.getHours()).padStart(2, "0")}:${String(ahora.getMinutes()).padStart(2, "0")}`;
  const tres = lasTresDeHoy(partida, ahora);
  const hechas = tres.filter((m) => m.completedAt).length;
  const agenda = eventosDeDia(partida.events, hoy);
  const deHoy = recordatoriosDeHoy(partida, ahora);
  const atrasados = (partida.reminders ?? []).filter((r) => !r.doneAt && r.day && r.day < hoy);
  const proximo = proximoRecordatorio(partida, ahora);
  const proximoOtroDia = proximo && !deHoy.includes(proximo) ? proximo : null;
  const vencido = (r: Recordatorio) => {
    const m = momento(r);
    return m !== null && m <= ahora;
  };

  return (
    <div className="hoy">
      {alertas.length > 0 && (
        <div className="tarjeta aviso">
          <h2>¡Ahora!</h2>
          <ul>{alertas.map((r) => <li key={r.id}>{r.time} · {r.title}</li>)}</ul>
          <button onClick={alEntendido}>Entendido</button>
        </div>
      )}

      <div className="tarjeta">
        <h2>
          Las 3 de hoy
          {tres.length > 0 && <span className="contador">{hechas}/{tres.length}</span>}
        </h2>
        {tres.length === 0 ? (
          <p className="suave">Aún no las has elegido en Excelsior.</p>
        ) : (
          <>
            <div className="progreso"><div style={{ width: `${(hechas / tres.length) * 100}%` }} /></div>
            <ul>
              {tres.map((m) => (
                <li key={m.id} className={m.completedAt ? "hecha" : ""}>
                  <span className="marca">{m.completedAt ? "✓" : "○"}</span> {m.title}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="tarjeta">
        <h2>Agenda de hoy</h2>
        {agenda.length === 0 ? (
          <p className="suave">Nada en el calendario.</p>
        ) : (
          <ul>
            {agenda.map((e) => (
              <li key={e.id} className={e.time && (e.end ?? e.time) < horaActual ? "hecha" : ""}>
                <span className="hora">{e.time ?? "todo el día"}</span> {e.title}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="tarjeta">
        <h2>Recordatorios</h2>
        {atrasados.length + deHoy.length === 0 && <p className="suave">Nada pendiente para hoy.</p>}
        <ul>
          {atrasados.map((r) => <li key={r.id} className="atrasado"><span className="hora">{r.day}</span> {r.title}</li>)}
          {deHoy.map((r) => (
            <li key={r.id} className={vencido(r) ? "atrasado" : ""}>
              <span className="hora">{r.time ?? "—"}</span> {r.title}
            </li>
          ))}
        </ul>
        {proximoOtroDia && <p className="suave">Próximo: {proximoOtroDia.day} {proximoOtroDia.time} · {proximoOtroDia.title}</p>}
      </div>

      <button className="enlace" onClick={alRecargar}>↻ Actualizar</button>
    </div>
  );
}
