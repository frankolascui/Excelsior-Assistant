import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Avatar } from "../avatar";

type Props = { avatar: Avatar };

export function Personaje({ avatar }: Props) {
  // ¿Tiene los ojos cerrados ahora mismo?
  const [parpadeando, setParpadeando] = useState(false);

  // Parpadeo: cada 3-6 segundos cierra los ojos durante 150 ms.
  useEffect(() => {
    let temporizador: number;

    const programarParpadeo = () => {
      const espera = 3000 + Math.random() * 3000;
      temporizador = window.setTimeout(() => {
        setParpadeando(true);
        window.setTimeout(() => setParpadeando(false), 150);
        programarParpadeo(); // vuelve a programar el siguiente
      }, espera);
    };

    programarParpadeo();
    return () => window.clearTimeout(temporizador); // limpieza al cerrar
  }, []);

  // Al pulsar con el botón izquierdo, Tauri mueve la ventana con el ratón.
  const empezarArrastre = (evento: React.MouseEvent) => {
    if (evento.button === 0) {
      getCurrentWindow().startDragging();
    }
  };

  const sprite = parpadeando ? avatar.sprites.parpadeo : avatar.sprites.reposo;

  return (
    <img
      className="personaje"
      src={sprite}
      alt={avatar.nombre}
      draggable={false}
      onMouseDown={empezarArrastre}
      style={{ width: 87 * avatar.escala }}
    />
  );
}
