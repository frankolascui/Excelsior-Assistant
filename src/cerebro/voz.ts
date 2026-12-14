// Voz de Chip con las voces que ya trae Windows (gratis y sin internet).
// Usa la "Web Speech API" del navegador interno del robot.

const CLAVE_SILENCIO = "chip-silenciado";

export const estaSilenciado = () => localStorage.getItem(CLAVE_SILENCIO) === "1";
export const silenciar = (si: boolean) => localStorage.setItem(CLAVE_SILENCIO, si ? "1" : "0");

function vozEspanola(): SpeechSynthesisVoice | undefined {
  const voces = window.speechSynthesis?.getVoices() ?? [];
  return voces.find((v) => v.lang === "es-ES") ?? voces.find((v) => v.lang.startsWith("es"));
}

/** Lee un texto en voz alta. Devuelve false si este PC no tiene voces disponibles. */
export function hablar(texto: string, alEmpezar?: () => void, alTerminar?: () => void): boolean {
  if (estaSilenciado() || !("speechSynthesis" in window)) return false;
  window.speechSynthesis.cancel(); // corta lo que estuviera diciendo
  const frase = new SpeechSynthesisUtterance(texto.replace(/[*_#`]/g, "")); // sin símbolos de formato
  const voz = vozEspanola();
  if (voz) frase.voice = voz;
  frase.lang = voz?.lang ?? "es-ES";
  frase.rate = 1.05;
  frase.pitch = 1.3; // un poco más aguda: es un robot pequeño
  frase.onstart = () => alEmpezar?.();
  frase.onend = () => alTerminar?.();
  frase.onerror = () => alTerminar?.();
  window.speechSynthesis.speak(frase);
  return true;
}

export const callar = () => window.speechSynthesis?.cancel();
