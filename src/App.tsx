import { useEffect, useState } from "react";
import { cargarAvatar, type Avatar } from "./avatar";
import { Personaje } from "./componentes/Personaje";
import { Panel } from "./componentes/Panel";
import { Login } from "./componentes/Login";
import { useExcelsior } from "./excelsior/useExcelsior";
import { recordatoriosVencidos, type Recordatorio } from "./excelsior/partida";
import { marcarAvisado, notificar, yaAvisado } from "./avisos";
import { activarClicsAtravesables } from "./atravesable";
import "./App.css";

const AVATAR_ACTUAL = "robot-chip";
const MEDIO_MINUTO = 30 * 1000;

export default function App() {
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const [abierto, setAbierto] = useState(false); // ¿panel abierto?
  const [ahora, setAhora] = useState(new Date()); // reloj interno
  const [alertas, setAlertas] = useState<Recordatorio[]>([]);
  const [estadoAviso, setEstadoAviso] = useState<string | null>(null);
  const { session, cargandoSesion, partida, error, recargar } = useExcelsior();

  useEffect(() => {
    cargarAvatar(AVATAR_ACTUAL).then(setAvatar).catch(console.error);
  }, []);

  // Las zonas transparentes dejan pasar los clics (ver atravesable.ts).
  useEffect(() => activarClicsAtravesables(), []);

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

  const abrirPanel = (abrir: boolean) => setAbierto(abrir);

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
              estadoAviso={estadoAviso}
              alProbarAviso={async () => setEstadoAviso(await notificar(avatar.nombre, { id: "prueba", title: "Esto es un aviso de prueba" }))}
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
