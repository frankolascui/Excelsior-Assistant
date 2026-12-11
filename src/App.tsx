import { useEffect, useState } from "react";
import { cargarAvatar, type Avatar } from "./avatar";
import { Personaje } from "./componentes/Personaje";
import "./App.css";

// Cambia este id para usar otro avatar de public/avatares/
const AVATAR_ACTUAL = "robot-chip";

export default function App() {
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Al arrancar, carga el avatar una sola vez.
  useEffect(() => {
    cargarAvatar(AVATAR_ACTUAL)
      .then(setAvatar)
      .catch((e) => setError(String(e)));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!avatar) return null; // aún cargando

  return (
    <main className="escenario">
      <Personaje avatar={avatar} />
    </main>
  );
}
