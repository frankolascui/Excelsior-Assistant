import { useEffect, useRef, useState } from "react";
import type { Avatar } from "../avatar";
import type { Partida } from "../excelsior/partida";
import { construirContexto, esCoffeeTime, PETICION_COFFEE_TIME } from "../cerebro/contexto";
import { preguntar, type Audio, type Mensaje } from "../cerebro/chat";
import { explicarErrorMicro, grabarVoz, type Grabacion } from "../cerebro/audio";
import { callar, hablar } from "../cerebro/voz";

type Props = {
  avatar: Avatar;
  partida: Partida | null;
  alHablar: (hablando: boolean) => void; // para animar al robot mientras habla
  alEscuchar: (escuchando: boolean) => void; // para que el robot "ponga la oreja" mientras grabas
  invocacion: number; // sube cada vez que pulsas el atajo: empieza a escuchar
  alPensar: (pensando: boolean) => void; // para que el robot ponga cara de "pensando"
};

const RAPIDAS: { etiqueta: string; mensaje: string }[] = [
  { etiqueta: "¿Qué tengo hoy?", mensaje: "¿Qué tengo hoy?" },
  { etiqueta: "¿Qué hago ahora?", mensaje: "¿Qué debería hacer ahora mismo?" },
  { etiqueta: "☕ Coffee Time", mensaje: "Coffee Time" },
  { etiqueta: "Resume mi semana", mensaje: "Resúmeme mi semana" },
];

export function Chat({ avatar, partida, alHablar, alEscuchar, invocacion, alPensar }: Props) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const final = useRef<HTMLDivElement>(null);

  useEffect(() => {
    alPensar(pensando);
  }, [pensando, alPensar]);

  // Baja el scroll al último mensaje.
  useEffect(() => {
    final.current?.scrollIntoView({ block: "end" });
  }, [mensajes, pensando]);

  // Una sola función para texto y voz. Con `audio`, lo que se ve en pantalla es lo que Gemini entendió.
  const enviar = async (entrada: string, audio?: Audio) => {
    const limpio = entrada.trim();
    if ((!limpio && !audio) || pensando) return;
    const coffee = !audio && esCoffeeTime(limpio);
    const pedido: Mensaje = { rol: "usuario", texto: audio ? "(mensaje de voz)" : coffee ? PETICION_COFFEE_TIME : limpio };
    const historial = [...mensajes, pedido];

    // En pantalla enseñamos lo que escribiste, no la petición larga del Coffee Time.
    const previo = audio ? [...mensajes, { rol: "usuario" as const, texto: "🎤 …" }] : [...mensajes, { rol: "usuario" as const, texto: limpio }];
    setMensajes(previo);
    setTexto("");
    setPensando(true);
    setError(null);
    try {
      const sistema = construirContexto(avatar, partida, new Date());
      const { texto: respuesta, transcripcion } = await preguntar(sistema, historial, coffee ? "coffee" : "chat", audio);
      setMensajes((m) => {
        const copia = [...m];
        if (audio) copia[copia.length - 1] = { rol: "usuario", texto: transcripcion ? `🎤 ${transcripcion}` : "🎤 (no se entiende)" };
        return [...copia, { rol: "chip", texto: respuesta }];
      });
      hablar(respuesta, () => alHablar(true), () => alHablar(false));
    } catch (e) {
      if (audio) setMensajes((m) => m.slice(0, -1)); // quitamos el "🎤 …" que no llegó a nada
      setError(`No he podido pensar: ${(e as Error).message}`);
    } finally {
      setPensando(false);
    }
  };

  // ---------- Micrófono ----------
  const grabacion = useRef<Grabacion | null>(null);
  const [escuchando, setEscuchando] = useState(false);
  const [nivel, setNivel] = useState(0);
  const [ultimoAudio, setUltimoAudio] = useState<string | null>(null); // para oír lo que se grabó

  const escuchar = async () => {
    if (escuchando) {
      grabacion.current?.parar(); // pulsar otra vez = "ya he terminado"
      return;
    }
    if (pensando) return;
    callar(); // si Chip estaba hablando, que se calle para no grabarse a sí mismo
    alHablar(false);
    setError(null);
    try {
      const g = await grabarVoz(setNivel);
      grabacion.current = g;
      setEscuchando(true);
      alEscuchar(true);
      const wav = await g.resultado;
      setEscuchando(false);
      alEscuchar(false);
      grabacion.current = null;
      if (wav) {
        setUltimoAudio(`data:audio/wav;base64,${wav}`);
        await enviar("", { mime: "audio/wav", data: wav });
      }
      else setError("No te he oído (el medidor de volumen no se movió). Mira la guía: «El micrófono no capta».");
    } catch (e) {
      setEscuchando(false);
      alEscuchar(false);
      grabacion.current = null;
      setError(explicarErrorMicro(e));
    }
  };

  // El atajo de teclado (Ctrl+Alt+C) sube `invocacion`: empezamos a escuchar. El 0 inicial no cuenta.
  const escucharRef = useRef(escuchar);
  escucharRef.current = escuchar; // siempre la versión más reciente (con el estado actual)
  useEffect(() => {
    if (invocacion > 0) void escucharRef.current();
  }, [invocacion]);

  const nuevaConversacion = () => {
    callar();
    alHablar(false);
    setMensajes([]);
    setError(null);
    setUltimoAudio(null);
  };

  return (
    <div className="chat">
      <div className="chat-mensajes">
        {mensajes.length === 0 && (
          <>
            <p className="suave">Pregúntame lo que quieras. Prueba con una de estas:</p>
            <div className="rapidas">
              {RAPIDAS.map((r) => (
                <button key={r.etiqueta} type="button" className="chip" onClick={() => void enviar(r.mensaje)} disabled={pensando}>
                  {r.etiqueta}
                </button>
              ))}
            </div>
          </>
        )}
        {mensajes.map((m, i) => (
          <p key={i} className={m.rol === "chip" ? "msg-chip" : "msg-yo"}>
            {m.texto}
          </p>
        ))}
        {ultimoAudio && !escuchando && (
          <p className="suave">
            Lo que se grabó:{" "}
            <audio controls src={ultimoAudio} style={{ height: 28, width: "100%" }} />
          </p>
        )}
        {escuchando && (
          <div className="medidor" title="Volumen de tu voz">
            <div className="medidor-barra" style={{ width: `${Math.min(100, nivel * 600)}%` }} />
          </div>
        )}
        {pensando && <p className="msg-chip suave">{avatar.nombre} está pensando…</p>}
        {error && <p className="error">{error}</p>}
        <div ref={final} />
      </div>
      <form
        className="chat-entrada"
        onSubmit={(e) => {
          e.preventDefault();
          void enviar(texto);
        }}
      >
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={escuchando ? "Te escucho…" : `Habla con ${avatar.nombre}…`} />
        <button
          type="button"
          className={escuchando ? "mic activo" : "mic"}
          onClick={escuchar}
          disabled={pensando}
          title="Hablar (se para solo cuando callas)"
          style={escuchando ? { boxShadow: `0 0 0 ${Math.min(6, nivel * 120)}px rgba(240,169,60,.45)` } : undefined}
        >
          🎤
        </button>
        <button disabled={pensando}>→</button>
      </form>
      {mensajes.length > 0 && (
        <button type="button" className="enlace nueva" onClick={nuevaConversacion}>
          ↺ Nueva conversación
        </button>
      )}
    </div>
  );
}
