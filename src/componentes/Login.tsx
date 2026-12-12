import { useState } from "react";
import { enviarCodigo, verificarCodigo } from "../excelsior/cliente";

// Dos pasos, igual que en la web: 1) tu email, 2) el código que te llega al correo.
export function Login() {
  const [email, setEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  const [paso, setPaso] = useState<"email" | "codigo">("email");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); // evita que el formulario recargue la página
    setOcupado(true);
    const fallo = await enviarCodigo(email);
    setOcupado(false);
    setError(fallo);
    if (!fallo) setPaso("codigo");
  };

  const verificar = async (e: React.FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    const fallo = await verificarCodigo(email, codigo);
    setOcupado(false);
    setError(fallo); // si va bien, useExcelsior detecta la sesión solo
  };

  return (
    <div className="panel-seccion">
      <h2>Conecta tu Excelsior</h2>
      {paso === "email" ? (
        <form onSubmit={enviar}>
          <input type="email" placeholder="tu email de Excelsior" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <button disabled={ocupado}>Enviar código</button>
        </form>
      ) : (
        <form onSubmit={verificar}>
          <p className="suave">Te he enviado un código a {email}.</p>
          <input inputMode="numeric" placeholder="código" value={codigo} onChange={(e) => setCodigo(e.target.value)} required />
          <button disabled={ocupado}>Entrar</button>
          <button type="button" className="enlace" onClick={() => setPaso("email")}>Cambiar email</button>
        </form>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
