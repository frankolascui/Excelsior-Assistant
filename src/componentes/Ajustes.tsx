// Pestaña «Ajustes»: cómo es Chip y cómo se comporta. Todo se guarda en este PC.
import { useState } from "react";
import type { Avatar } from "../avatar";
import { guardarEstilo, guardarNotas, leerEstilo, leerNotas, MAX_NOTAS } from "../cerebro/personalidad";
import { guardarContorno, leerContorno, type Contorno } from "./Personaje3D";
import { cerrarSesion } from "../excelsior/cliente";

type Props = {
  avatar: Avatar;
  email: string | null;
  minutosEsconder: number;
  opcionesEsconder: number[];
  alCambiarEsconder: (minutos: number) => void;
  silenciado: boolean;
  alCambiarVoz: (silenciado: boolean) => void;
  alProbarAviso: () => void;
  estadoAviso: string | null;
  fallo3d: string | null; // por qué no se ve el avatar 3D (null = va bien)
};

export function Ajustes(p: Props) {
  const [estilo, setEstilo] = useState(() => leerEstilo(p.avatar));
  const [notas, setNotas] = useState(leerNotas);
  const [contorno, setContorno] = useState<Contorno>(leerContorno);

  const elegirEstilo = (id: string) => {
    guardarEstilo(id);
    setEstilo(id);
  };

  return (
    <div className="ajustes">
      <div className="tarjeta">
        <h2>Cómo habla {p.avatar.nombre}</h2>
        <div className="estilos">
          {p.avatar.estilos.map((e) => (
            <button key={e.id} className={e.id === estilo ? "estilo activo" : "estilo"} onClick={() => elegirEstilo(e.id)} title={e.texto}>
              {e.nombre}
            </button>
          ))}
        </div>
        <p className="suave">{p.avatar.estilos.find((e) => e.id === estilo)?.texto}</p>
        <label className="suave" htmlFor="notas">Tus notas para {p.avatar.nombre} (opcional)</label>
        <textarea
          id="notas"
          value={notas}
          maxLength={MAX_NOTAS}
          rows={3}
          placeholder="Ej.: No me hables de deporte por la mañana. Llámame Nico."
          onChange={(e) => setNotas(e.target.value)}
          onBlur={() => guardarNotas(notas)}
        />
        <p className="suave">{notas.length}/{MAX_NOTAS} · se aplica desde el siguiente mensaje</p>
      </div>

      <div className="tarjeta">
        <h2>Comportamiento</h2>
        <label className="fila">
          <span>Esconderme tras</span>
          <select value={p.minutosEsconder} onChange={(e) => p.alCambiarEsconder(Number(e.target.value))}>
            {p.opcionesEsconder.map((m) => <option key={m} value={m}>{m === 0 ? "nunca" : `${m} min`}</option>)}
          </select>
        </label>
        <p className="suave">Vuelvo con <b>Ctrl+Alt+C</b> o el icono junto al reloj.</p>
        <label className="fila">
          <span>Voz</span>
          <button className="enlace" onClick={() => p.alCambiarVoz(!p.silenciado)}>{p.silenciado ? "🔇 apagada" : "🔊 encendida"}</button>
        </label>
        <div className="fila">
          <span>Avisos de Windows</span>
          <button className="enlace" onClick={p.alProbarAviso}>Probar aviso</button>
        </div>
        {p.estadoAviso && <p className="suave">{p.estadoAviso}</p>}
      </div>

      <div className="tarjeta">
        <h2>Contorno del avatar 3D</h2>
        <div className="estilos">
          {(["normal", "fino", "ninguno"] as Contorno[]).map((c) => (
            <button key={c} className={c === contorno ? "estilo activo" : "estilo"} onClick={() => { guardarContorno(c); setContorno(c); }}>
              {c[0].toUpperCase() + c.slice(1)}
            </button>
          ))}
        </div>
        <p className="suave">Se aplica la próxima vez que Chip aparezca (Ocultar y volver a llamarlo).</p>
      </div>

      {p.fallo3d && (
        <div className="tarjeta aviso">
          <h2>Avatar 3D</h2>
          <p className="error">{p.fallo3d}</p>
        </div>
      )}

      <div className="tarjeta">
        <h2>Cuenta</h2>
        <p className="suave">{p.email ?? "Sin sesión"}</p>
        <button className="enlace" onClick={() => cerrarSesion()}>Cerrar sesión</button>
      </div>
    </div>
  );
}
