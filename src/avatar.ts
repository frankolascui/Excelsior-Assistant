// Un avatar es una carpeta dentro de public/avatares/ con:
//   - avatar.json  -> nombre, escala, sprites, personalidad base y estilos de personalidad
//   - un .png por cada estado del personaje
// Para crear otro avatar basta con copiar la carpeta y cambiar los dibujos y los textos.

// Los estados con dibujo propio. Si a un avatar le falta alguno, se usa «reposo».
export const ESTADOS = ["reposo", "parpadeo", "feliz", "pensando", "escuchando", "alerta", "triste", "dormido"] as const;
export type Estado = (typeof ESTADOS)[number];

export type EstiloPersonalidad = { id: string; nombre: string; texto: string };

export type Avatar = {
  id: string;
  nombre: string;
  escala: number; // cuántas veces se agranda el pixel art
  sprites: Record<Estado, string>; // ruta de cada dibujo
  personalidad: string; // quién es (siempre se usa)
  estilos: EstiloPersonalidad[]; // formas de hablar entre las que elegir
};

export async function cargarAvatar(id: string): Promise<Avatar> {
  const respuesta = await fetch(`/avatares/${id}/avatar.json`);
  if (!respuesta.ok) {
    throw new Error(`No encuentro el avatar "${id}"`);
  }
  const datos = await respuesta.json();

  // Convertimos los nombres de archivo en rutas completas; lo que falte usa «reposo».
  const sprites = {} as Record<Estado, string>;
  for (const estado of ESTADOS) {
    const archivo = datos.sprites[estado] ?? datos.sprites.reposo;
    sprites[estado] = `/avatares/${id}/${archivo}`;
  }

  return {
    id,
    nombre: datos.nombre,
    escala: datos.escala ?? 2,
    personalidad: datos.personalidad,
    estilos: datos.personalidades ?? [],
    sprites,
  };
}

/** Carga todos los dibujos en la caché del navegador para que al cambiar de cara no parpadee. */
export function precargarSprites(avatar: Avatar) {
  for (const ruta of new Set(Object.values(avatar.sprites))) {
    const imagen = new Image();
    imagen.src = ruta;
  }
}
