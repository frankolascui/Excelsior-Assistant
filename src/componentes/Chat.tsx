import { useEffect, useRef, useState } from "react";
import type { Avatar } from "../avatar";
import type { Partida } from "../excelsior/partida";
import { construirContexto, esCoffeeTime, PETICION_COFFEE_TIME } from "../cerebro/contexto";
import { preguntar, type Mensaje } from "../cerebro/chat";
import { callar, estaSilenciado, hablar, silenciar } from "../cerebro/voz";

type Props = {
  avatar: Avatar;
  partida: Partida | null;
  alHablar: (hablando: boolean) => void; // para animar al robot mientras habla
};

export function Chat({ avatar, partida, alHablar }: Props) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const [silencio, setSilencio] = useState(estaSilenciado());
  const [error, setError] = useState<string | null>(null);
  const final = useRef<HTMLDivElement>(null);

  // Baja el scroll al último mensaje.
  useEffect(() => {
    final.current?.scrollIntoView({ block: "end" });
  }, [mensajes, pensando]);

  const enviar = async (entrada: string) => {
    const limpio = entrada.trim();
    if (!limpio || pensando) return;
    const coffee = esCoffeeTime(limpio);
    const pedido: Mensaje = { rol: "usuario", texto: coffee ? PETICION_COFFEE_TIME : limpio };
    const historial = [...mensajes, pedido];

    // En pantalla enseñamos lo que escribiste, no la petición larga del Coffee Time.
    setMensajes([...mensajes, { rol: "usuario", texto: limpio }]);
    setTexto("");
    setPensando(true);
    setError(null);
    try {
      const sistema = construirContexto(avatar, partida, new Date());
      const respuesta = await preguntar(sistema, historial, coffee ? "coffee" : "chat");
      setMensajes((m) => [...m, { rol: "chip", texto: respuesta }]);
      hablar(respuesta, () => alHablar(true), () => alHablar(false));
    } catch (e) {
      setError(`No he podido pensar: ${(e as Error).message}`);
    } finally {
      setPensando(false);
    }
  };

  const alternarSilencio = () => {
    silenciar(!silencio);
    setSilencio(!silencio);
    if (!silencio) {
      callar();
      alHablar(false);
    }
  };

  return (
    <div className="chat">
      <div className="chat-mensajes">
        {mensajes.length === 0 && <p className="suave">Pregúntame lo que quieras, o escribe "Coffee Time".</p>}
        {mensajes.map((m, i) => (
          <p key={i} className={m.rol === "chip" ? "msg-chip" : "msg-yo"}>
            {m.texto}
          </p>
        ))}
        {pensando && <p className="msg-chip suave">{avatar.nombre} está pensando…</p>}
        {error && <p className="error">{error}</p>}
        <div ref={final} />
      </div>
      <form
        className="chat-entrada"
        onSubmit={(e) => {
          e.preventDefault();
          enviar(texto);
        }}
      >
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={`Habla con ${avatar.nombre}…`} />
        <button disabled={pensando}>→</button>
      </form>
      <div className="panel-botones">
        <button className="enlace" onClick={() => enviar("Coffee Time")} disabled={pensando}>
          ☕ Coffee Time
        </button>
        <button className="enlace" onClick={alternarSilencio}>
          {silencio ? "🔇 Voz apagada" : "🔊 Voz encendida"}
        </button>
      </div>
    </div>
  );
}
