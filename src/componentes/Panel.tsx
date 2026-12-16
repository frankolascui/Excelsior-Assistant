import type { Partida, Recordatorio } from "../excelsior/partida";
import { lasTresDeHoy, proximoRecordatorio, recordatoriosDeHoy } from "../excelsior/partida";
import { cerrarSesion } from "../excelsior/cliente";

type Props = {
  partida: Partida | null;
  error: string | null;
  ahora: Date;
  alertas: Recordatorio[];
  alEntendido: () => void;
  alRecargar: () => void;
  alProbarAviso: () => void;
  estadoAviso: string | null;
  minutosEsconder: number;
  opcionesEsconder: number[];
  alCambiarEsconder: (minutos: number) => void;
};

export function Panel({ partida, error, ahora, alertas, alEntendido, alRecargar, alProbarAviso, estadoAviso, minutosEsconder, opcionesEsconder, alCambiarEsconder }: Props) {
  if (error) return <div className="panel-seccion"><p className="error">{error}</p></div>;
  if (!partida) return <div className="panel-seccion"><p className="suave">Leyendo tu partida…</p></div>;

  const tres = lasTresDeHoy(partida, ahora);
  const deHoy = recordatoriosDeHoy(partida, ahora);
  const proximo = proximoRecordatorio(partida, ahora);
  // El próximo solo se enseña aparte si no es de hoy (si es de hoy ya sale en la lista).
  const proximoOtroDia = proximo && !deHoy.includes(proximo) ? proximo : null;

  return (
    <>
      {alertas.length > 0 && (
        <div className="panel-seccion aviso">
          <h2>¡Ahora!</h2>
          <ul>{alertas.map((r) => <li key={r.id}>{r.time} · {r.title}</li>)}</ul>
          <button onClick={alEntendido}>Entendido</button>
        </div>
      )}

      <div className="panel-seccion">
        <h2>Las 3 de hoy</h2>
        {tres.length === 0 ? (
          <p className="suave">Aún no las has elegido en Excelsior.</p>
        ) : (
          <ul>
            {tres.map((m) => (
              <li key={m.id} className={m.completedAt ? "hecha" : ""}>
                {m.completedAt ? "✓" : "○"} {m.title}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="panel-seccion">
        <h2>Recordatorios de hoy</h2>
        {deHoy.length === 0 ? (
          <p className="suave">Nada para hoy.</p>
        ) : (
          <ul>{deHoy.map((r) => <li key={r.id}>{r.time ?? "—"} · {r.title}</li>)}</ul>
        )}
        {proximoOtroDia && (
          <p className="suave">Próximo: {proximoOtroDia.day} {proximoOtroDia.time} · {proximoOtroDia.title}</p>
        )}
      </div>

      {estadoAviso && <p className="suave">{estadoAviso}</p>}

      <p className="suave">
        Esconderme tras{" "}
        <select value={minutosEsconder} onChange={(e) => alCambiarEsconder(Number(e.target.value))}>
          {opcionesEsconder.map((m) => (
            <option key={m} value={m}>{m === 0 ? "nunca" : `${m} min`}</option>
          ))}
        </select>{" "}
        sin usarme. Vuelvo con <b>Ctrl+Alt+C</b> o el icono junto al reloj.
      </p>

      <div className="panel-botones">
        <button className="enlace" onClick={alRecargar}>Actualizar</button>
        <button className="enlace" onClick={alProbarAviso}>Probar aviso</button>
        <button className="enlace" onClick={() => cerrarSesion()}>Cerrar sesión</button>
      </div>
    </>
  );
}
