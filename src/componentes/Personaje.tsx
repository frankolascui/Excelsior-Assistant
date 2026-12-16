import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Avatar } from "../avatar";

type Props = {
  avatar: Avatar;
  alerta: boolean; // hay un recordatorio vencido: el robot se agita
  hablando: boolean; // está hablando: da saltitos
  escuchando: boolean; // te está oyendo: se queda atento
  alHacerClic: () => void;
};

export function Personaje({ avatar, alerta, hablando, escuchando, alHacerClic }: Props) {
  const [parpadeando, setParpadeando] = useState(false);
  // Dónde se pulsó el ratón (o null si no está pulsado).
  const pulsacion = useRef<{ x: number; y: number } | null>(null);

  // Parpadeo: cada 3-6 segundos cierra los ojos durante 150 ms.
  useEffect(() => {
    let temporizador: number;
    const programarParpadeo = () => {
      temporizador = window.setTimeout(() => {
        setParpadeando(true);
        window.setTimeout(() => setParpadeando(false), 150);
        programarParpadeo();
      }, 3000 + Math.random() * 3000);
    };
    programarParpadeo();
    return () => window.clearTimeout(temporizador);
  }, []);

  // ¿Clic o arrastre? Si el ratón se mueve más de 4 px con el botón pulsado, es arrastre.
  const alPulsar = (e: React.MouseEvent) => {
    if (e.button === 0) pulsacion.current = { x: e.screenX, y: e.screenY };
  };
  const alMover = (e: React.MouseEvent) => {
    const p = pulsacion.current;
    if (p && Math.hypot(e.screenX - p.x, e.screenY - p.y) > 4) {
      pulsacion.current = null;
      getCurrentWindow().startDragging();
    }
  };
  const alSoltar = () => {
    if (pulsacion.current) alHacerClic(); // no se movió: era un clic
    pulsacion.current = null;
  };

  const sprite = parpadeando ? avatar.sprites.parpadeo : avatar.sprites.reposo;

  return (
    <div className="personaje-caja">
      {alerta && <span className="exclamacion">!</span>}
      <img
        className={["personaje", alerta && "alerta", hablando && "hablando", escuchando && "escuchando"].filter(Boolean).join(" ")}
        src={sprite}
        alt={avatar.nombre}
        draggable={false}
        onMouseDown={alPulsar}
        onMouseMove={alMover}
        onMouseUp={alSoltar}
        style={{ width: 87 * avatar.escala }}
      />
    </div>
  );
}
