import { useCallback, useEffect, useState } from "react";
import { cargarAvatar, precargarSprites, type Avatar, type Estado } from "./avatar";
import { Personaje } from "./componentes/Personaje";
import { Personaje3D } from "./componentes/Personaje3D";
import { Panel } from "./componentes/Panel";
import { Ajustes } from "./componentes/Ajustes";
import { Login } from "./componentes/Login";
import { Chat } from "./componentes/Chat";
import { useExcelsior } from "./excelsior/useExcelsior";
import { animoDelDia } from "./excelsior/animo";
import { recordatoriosVencidos, type Recordatorio } from "./excelsior/partida";
import { marcarAvisado, notificar, yaAvisado } from "./avisos";
import { activarClicsAtravesables } from "./atravesable";
import { estaSilenciado, silenciar, callar } from "./cerebro/voz";
import { listen } from "@tauri-apps/api/event";
import { mostrarVentana, OPCIONES_MINUTOS, useEsconderse } from "./useEsconderse";
import "./App.css";

const AVATAR_ACTUAL = "robot-chip";
const MEDIO_MINUTO = 30 * 1000;
const SUENO_MS = 90 * 1000; // sin actividad durante 90 s con el panel cerrado: se duerme

type Pestana = "hablar" | "hoy" | "ajustes";

export default function App() {
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const [abierto, setAbierto] = useState(false); // ¿panel abierto?
  const [ahora, setAhora] = useState(new Date()); // reloj interno
  const [alertas, setAlertas] = useState<Recordatorio[]>([]);
  const [estadoAviso, setEstadoAviso] = useState<string | null>(null);
  const [pestana, setPestana] = useState<Pestana>("hablar");
  const [hablando, setHablando] = useState(false); // Chip está diciendo algo en voz alta
  const [escuchando, setEscuchando] = useState(false); // Chip te está oyendo (micrófono abierto)
  const [pensando, setPensando] = useState(false); // Chip espera la respuesta de Gemini
  const [dormido, setDormido] = useState(false);
  const [fallo3d, setFallo3d] = useState<string | null>(null); // sin modelo .vrm (o sin WebGL): se usa el pixel art
  const [silenciado, setSilenciado] = useState(estaSilenciado());
  const [invocacion, setInvocacion] = useState(0); // sube con cada Ctrl+Alt+C
  const { session, cargandoSesion, partida, error, recargar } = useExcelsior();
  const esconderse = useEsconderse(abierto || hablando || escuchando || pensando || alertas.length > 0);

  useEffect(() => {
    cargarAvatar(AVATAR_ACTUAL)
      .then((a) => {
        precargarSprites(a);
        setAvatar(a);
      })
      .catch(console.error);
  }, []);

  // Las zonas transparentes dejan pasar los clics (ver atravesable.ts).
  useEffect(() => activarClicsAtravesables(), []);

  // Ctrl+Alt+C (lo registra Rust): abre el panel en "Hablar" y empieza a escuchar.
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

  // Sueño: tras 90 s sin que hagas nada (y con el panel cerrado) Chip se duerme; cualquier gesto lo despierta.
  useEffect(() => {
    setDormido(false);
    if (abierto) return;
    const id = window.setTimeout(() => setDormido(true), SUENO_MS);
    return () => window.clearTimeout(id);
  }, [esconderse.actividad, abierto]);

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
    setAbierto(true);
    void mostrarVentana(); // si estaba escondido, reaparece
  }, [partida, ahora, avatar]);

  const alFallar3d = useCallback((motivo: string) => setFallo3d(motivo), []);
  const alPensar = useCallback((p: boolean) => setPensando(p), []);

  if (!avatar) return null;

  // Qué cara pone: manda lo más urgente.
  const estado: Estado =
    alertas.length > 0 ? "alerta"
    : escuchando ? "escuchando"
    : pensando ? "pensando"
    : hablando ? "feliz"
    : dormido ? "dormido"
    : animoDelDia(partida, ahora) ?? "reposo";

  const textoEstado: Record<keyof Avatar["sprites"], string> = {
    reposo: "Aquí contigo",
    parpadeo: "Aquí contigo",
    feliz: hablando ? "Hablando…" : "¡Buen día! Las 3 hechas",
    pensando: "Pensando…",
    escuchando: "Te escucho",
    alerta: "Tienes un aviso",
    triste: "Quedan pendientes de hoy",
    dormido: "Descansando",
  };

  const cambiarVoz = (v: boolean) => {
    silenciar(v);
    setSilenciado(v);
    if (v) {
      callar();
      setHablando(false);
    }
  };

  return (
    <main className="escenario">
      {/* El panel siempre existe (así no se pierde la conversación); solo se oculta. */}
      <section className="panel" hidden={!abierto}>
        {cargandoSesion ? null : session ? (
          <>
            <header className="cabecera">
              <img src={avatar.sprites[estado]} alt="" className="cabecera-cara" />
              <div className="cabecera-texto">
                <strong>{avatar.nombre}</strong>
                <div className="suave">{textoEstado[estado]}</div>
              </div>
              <button className="enlace ocultar" onClick={esconderse.esconderAhora} title="Esconder a Chip (vuelve con Ctrl+Alt+C o desde el icono junto al reloj)">
                Ocultar
              </button>
            </header>
            <nav className="pestanas">
              <button className={pestana === "hablar" ? "activa" : ""} onClick={() => setPestana("hablar")}>💬 Hablar</button>
              <button className={pestana === "hoy" ? "activa" : ""} onClick={() => setPestana("hoy")}>
                📋 Hoy{alertas.length > 0 ? " !" : ""}
              </button>
              <button className={pestana === "ajustes" ? "activa" : ""} onClick={() => setPestana("ajustes")}>⚙ Ajustes</button>
            </nav>
            <div className="contenido" hidden={pestana !== "hablar"}>
              <Chat avatar={avatar} partida={partida} alHablar={setHablando} alEscuchar={setEscuchando} invocacion={invocacion} alPensar={alPensar} />
            </div>
            <div className="contenido" hidden={pestana !== "hoy"}>
              <Panel
                partida={partida}
                error={error}
                ahora={ahora}
                alertas={alertas}
                alEntendido={() => setAlertas([])}
                alRecargar={recargar}
              />
            </div>
            <div className="contenido" hidden={pestana !== "ajustes"}>
              <Ajustes
                avatar={avatar}
                email={session.user.email ?? null}
                minutosEsconder={esconderse.minutos}
                opcionesEsconder={OPCIONES_MINUTOS}
                alCambiarEsconder={esconderse.setMinutos}
                silenciado={silenciado}
                alCambiarVoz={cambiarVoz}
                alProbarAviso={async () => setEstadoAviso(await notificar(avatar.nombre, { id: "prueba", title: "Esto es un aviso de prueba" }))}
                estadoAviso={estadoAviso}
                fallo3d={fallo3d}
              />
            </div>
          </>
        ) : (
          <Login />
        )}
      </section>
      {fallo3d !== null || esconderse.oculto ? (
        <Personaje avatar={avatar} estado={estado} alHacerClic={() => setAbierto(!abierto)} />
      ) : (
        <Personaje3D estado={estado} hablando={hablando} alHacerClic={() => setAbierto(!abierto)} alFallar={alFallar3d} />
      )}
    </main>
  );
}
