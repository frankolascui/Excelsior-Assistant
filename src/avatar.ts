// Un avatar es una carpeta dentro de public/avatares/ con:
//   - avatar.json  -> nombre, escala, sprites y personalidad
//   - un .png por cada estado del personaje (reposo, parpadeo...)
// Para crear otro avatar basta con copiar la carpeta y cambiar los dibujos.

export type Avatar = {
  id: string;
  nombre: string;
  escala: number; // cuántas veces se agranda el pixel art
  sprites: {
    reposo: string;
    parpadeo: string;
  };
  personalidad: string; // la usará el cerebro (Gemini) en la Fase 3
};

export async function cargarAvatar(id: string): Promise<Avatar> {
  const respuesta = await fetch(`/avatares/${id}/avatar.json`);
  if (!respuesta.ok) {
    throw new Error(`No encuentro el avatar "${id}"`);
  }
  const datos = await respuesta.json();

  // Convertimos los nombres de archivo en rutas completas.
  return {
    id,
    nombre: datos.nombre,
    escala: datos.escala ?? 2,
    personalidad: datos.personalidad,
    sprites: {
      reposo: `/avatares/${id}/${datos.sprites.reposo}`,
      parpadeo: `/avatares/${id}/${datos.sprites.parpadeo}`,
    },
  };
}
