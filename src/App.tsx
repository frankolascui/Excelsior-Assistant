import { useEffect, useRef, useState } from "react";
import { cargarAvatar, type Avatar } from "./avatar";
import { Personaje } from "./componentes/Personaje";
import { Panel } from "./componentes/Panel";
import { Login } from "./componentes/Login";
import { useExcelsior } from "./excelsior/useExcelsior";
import { recordatoriosVencidos, type Recordatorio } from "./excelsior/partida";
import { marcarAvisado, notificar, yaAvisado } from "./avisos";
import { ajustarVentana } from "./ventana";
import "./App.css";

const AVATAR_ACTUAL = "robot-chip";
const MEDIO_MINUTO = 30 * 1000;

export default function App() {
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const [abierto, setAbierto] = useState(false); // ¿panel abierto?
  const [ahora, setAhora] = useState(new Date()); // reloj interno
  const [alertas, setAlertas] = useState<Recordatorio[]>([]);
  const { session, cargandoSesion, partida, error, recargar } = useExcelsior();

  useEffect(() => {
    cargarAvatar(AVATAR_ACTUAL).then(setAvatar).catch(console.error);
  }, []);

  // Reloj: cada 30 s actualiza la hora (sirve también para cambiar de día a medianoche).
  useEffect(() => {
    const id = window.setInterval(() => setAhora(new Date()), MEDIO_MINUTO);
    return () => window.clearInterval(id);
  }, []);

  // Vigilante: con cada tic del reloj, busca recordatorios que acaban de vencer.
  useEffect(() => {
    if (!partida || !avatar) return;
    const nuevos = recordatoriosVencidos(partida, ahora).filter((r) => !yaAvisado(r));
    if (nuevos.length === 0) return;
    nuevos.forEach((r) => {
      marcarAvisado(r);
      notificar(avatar.nombre, r);
    });
    setAlertas((antes) => [...antes, ...nuevos]);
    abrirPanel(true);
  }, [partida, ahora, avatar]);

  // Windows no puede mover y cambiar el tamaño a la vez: son dos pasos, y entre uno y otro
  // el robot daba un salto. Truco: lo hacemos invisible un instante, cambiamos la ventana
  // y lo volvemos a enseñar ya colocado. Como la ventana es transparente, no se nota.
  const cambiando = useRef(false);
  const abrirPanel = async (abrir: boolean) => {
    if (abrir === abierto || cambiando.current) return;
    cambiando.current = true;
    document.body.style.opacity = "0";
    if (abrir) {
      await ajustarVentana(true); // primero la ventana grande…
      setAbierto(true); // …y luego el bocadillo
    } else {
      setAbierto(false); // primero quitamos el bocadillo…
      await ajustarVentana(false); // …y luego la ventana pequeña
    }
    // Esperamos a que React pinte el cambio antes de volver a enseñarlo.
    requestAnimationFrame(() => requestAnimationFrame(() => (document.body.style.opacity = "1")));
    cambiando.current = false;
  };

  if (!avatar) return null;

  return (
    <main className="escenario">
      {abierto && (
        <section className="panel">
          {cargandoSesion ? null : session ? (
            <Panel
              partida={partida}
              error={error}
              ahora={ahora}
              alertas={alertas}
              alEntendido={() => setAlertas([])}
              alRecargar={recargar}
              alProbarAviso={() => notificar(avatar.nombre, { id: "prueba", title: "Esto es un aviso de prueba" })}
            />
          ) : (
            <Login />
          )}
        </section>
      )}
      <Personaje avatar={avatar} alerta={alertas.length > 0} alHacerClic={() => abrirPanel(!abierto)} />
    </main>
  );
}
