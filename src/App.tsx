import { useEffect, useState } from "react";
import { cargarAvatar, type Avatar } from "./avatar";
import { Personaje } from "./componentes/Personaje";
import { Panel } from "./componentes/Panel";
import { Login } from "./componentes/Login";
import { Chat } from "./componentes/Chat";
import { useExcelsior } from "./excelsior/useExcelsior";
import { recordatoriosVencidos, type Recordatorio } from "./excelsior/partida";
import { marcarAvisado, notificar, yaAvisado } from "./avisos";
import { activarClicsAtravesables } from "./atravesable";
import { listen } from "@tauri-apps/api/event";
import { mostrarVentana, OPCIONES_MINUTOS, useEsconderse } from "./useEsconderse";
import "./App.css";

const AVATAR_ACTUAL = "robot-chip";
const MEDIO_MINUTO = 30 * 1000;

export default function App() {
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const [abierto, setAbierto] = useState(false); // ¿panel abierto?
  const [ahora, setAhora] = useState(new Date()); // reloj interno
  const [alertas, setAlertas] = useState<Recordatorio[]>([]);
  const [estadoAviso, setEstadoAviso] = useState<string | null>(null);
  const [pestana, setPestana] = useState<"hoy" | "hablar">("hablar");
  const [hablando, setHablando] = useState(false); // Chip está diciendo algo en voz alta
  const [escuchando, setEscuchando] = useState(false); // Chip te está oyendo (micrófono abierto)
  const [invocacion, setInvocacion] = useState(0); // sube con cada Ctrl+Alt+C
  const { session, cargandoSesion, partida, error, recargar } = useExcelsior();
  const esconderse = useEsconderse(abierto || hablando || escuchando || alertas.length > 0);

  useEffect(() => {
    cargarAvatar(AVATAR_ACTUAL).then(setAvatar).catch(console.error);
  }, []);

  // Las zonas transparentes dejan pasar los clics (ver atravesable.ts).
  useEffect(() => activarClicsAtravesables(), []);

  // Ctrl+Alt+C (lo registra Rust): abre el bocadillo en "Hablar" y empieza a escuchar.
  useEffect(() => {
    const promesa = listen("invocar", () => {
      setPestana("hablar");
      setAbierto(true);
      setInvocacion((n) => n + 1);
    });
    return () => void promesa.then((quitar) => quitar());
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
    setPestana("hoy");
    abrirPanel(true);
    void mostrarVentana(); // si estaba escondido, reaparece
  }, [partida, ahora, avatar]);

  const abrirPanel = (abrir: boolean) => setAbierto(abrir);

  if (!avatar) return null;

  return (
    <main className="escenario">
      {/* El bocadillo siempre existe (así no se pierde la conversación); solo se oculta. */}
      <section className="panel" hidden={!abierto}>
        {cargandoSesion ? null : session ? (
          <>
            <nav className="pestanas">
              <button className={pestana === "hablar" ? "activa" : ""} onClick={() => setPestana("hablar")}>Hablar</button>
              <button className={pestana === "hoy" ? "activa" : ""} onClick={() => setPestana("hoy")}>
                Hoy{alertas.length > 0 ? " !" : ""}
              </button>
            </nav>
            <div hidden={pestana !== "hablar"}>
              <Chat avatar={avatar} partida={partida} alHablar={setHablando} alEscuchar={setEscuchando} invocacion={invocacion} />
            </div>
            <div hidden={pestana !== "hoy"}>
              <Panel
                partida={partida}
                error={error}
                ahora={ahora}
                alertas={alertas}
                alEntendido={() => setAlertas([])}
                alRecargar={recargar}
                estadoAviso={estadoAviso}
                minutosEsconder={esconderse.minutos}
                opcionesEsconder={OPCIONES_MINUTOS}
                alCambiarEsconder={esconderse.setMinutos}
                alProbarAviso={async () => setEstadoAviso(await notificar(avatar.nombre, { id: "prueba", title: "Esto es un aviso de prueba" }))}
              />
            </div>
          </>
        ) : (
          <Login />
        )}
      </section>
      <Personaje avatar={avatar} alerta={alertas.length > 0} hablando={hablando} escuchando={escuchando} alHacerClic={() => abrirPanel(!abierto)} />
    </main>
  );
}
