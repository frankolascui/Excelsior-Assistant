// Avatar 3D (VRM): se dibuja con three.js en un <canvas> transparente.
// El modelo vive en public/avatares/vtuber/modelo.vrm (no está en GitHub: su licencia prohíbe redistribuirlo).
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils, type VRM } from "@pixiv/three-vrm";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Estado } from "../avatar";

export const RUTA_MODELO_3D = "/avatares/vtuber/modelo.vrm";

type Props = {
  estado: Estado;
  hablando: boolean;
  alHacerClic: () => void;
  alFallar: (motivo: string) => void; // si no hay modelo o no se puede dibujar, App vuelve al pixel art
};

// Expresión de cada estado (las preset estándar de VRM 1.0) y cuánto se aplica.
const EXPRESION: Record<Estado, [string, number]> = {
  reposo: ["neutral", 0],
  parpadeo: ["neutral", 0],
  feliz: ["happy", 0.8],
  pensando: ["relaxed", 0.6],
  escuchando: ["surprised", 0.3],
  alerta: ["surprised", 0.9],
  triste: ["sad", 0.8],
  dormido: ["relaxed", 0.4],
};
const OTRAS = ["happy", "relaxed", "surprised", "sad"];

/** Las texturas de 2048×2048 pesan ~22 MB cada una en memoria; a este tamaño de pantalla con 1024 basta. */
function reducirTexturas(raiz: THREE.Object3D, maximo = 1024) {
  const hechas = new Set<THREE.Texture>();
  raiz.traverse((obj) => {
    const material = (obj as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const m of Array.isArray(material) ? material : material ? [material] : []) {
      for (const valor of Object.values(m)) {
        if (!(valor instanceof THREE.Texture) || hechas.has(valor)) continue;
        hechas.add(valor);
        const img = valor.image as (CanvasImageSource & { width: number; height: number }) | undefined;
        if (!img || img.width <= maximo || img.height <= maximo) continue;
        const k = maximo / Math.max(img.width, img.height);
        const lienzo = document.createElement("canvas");
        lienzo.width = Math.round(img.width * k);
        lienzo.height = Math.round(img.height * k);
        lienzo.getContext("2d")!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
        (img as { close?: () => void }).close?.(); // libera la copia grande (ImageBitmap)
        valor.image = lienzo;
        valor.needsUpdate = true;
      }
    }
  });
}

export function Personaje3D({ estado, hablando, alHacerClic, alFallar }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Lo que cambia con el tiempo lo leemos desde una ref para no reconstruir la escena.
  const vivo = useRef({ estado, hablando });
  vivo.current = { estado, hablando };
  const pulsacion = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const el = canvas.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: el, alpha: true, antialias: true });
    } catch (e) {
      alFallar(`No se pudo iniciar WebGL: ${(e as Error).message}`);
      return;
    }
    renderer.setPixelRatio(1); // más nítido con 2, pero gasta el doble de memoria y de GPU
    renderer.setSize(el.clientWidth, el.clientHeight, false);
    renderer.setClearColor(0x000000, 0);

    const escena = new THREE.Scene();
    const camara = new THREE.PerspectiveCamera(22, el.clientWidth / el.clientHeight, 0.1, 20);
    escena.add(new THREE.DirectionalLight(0xffffff, Math.PI).translateZ(2).translateY(2));
    escena.add(new THREE.AmbientLight(0xffffff, 0.6));

    let vrm: VRM | null = null;
    let cancelado = false;
    const cargador = new GLTFLoader();
    cargador.register((p) => new VRMLoaderPlugin(p));
    cargador.load(
      RUTA_MODELO_3D,
      (gltf) => {
        if (cancelado) return;
        vrm = gltf.userData.vrm as VRM;
        VRMUtils.rotateVRM0(vrm); // no hace nada en VRM 1.0; corrige los VRM 0.x
        // Los VRM salen en «T»: bajamos los brazos.
        const h = vrm.humanoid;
        h.getNormalizedBoneNode("leftUpperArm")?.rotation.set(0, 0, -1.2);
        h.getNormalizedBoneNode("rightUpperArm")?.rotation.set(0, 0, 1.2);
        reducirTexturas(vrm.scene);
        escena.add(vrm.scene);
        // Encuadre: cuerpo completo, mirando de frente.
        camara.position.set(0, 0.84, 4.35);
        camara.lookAt(0, 0.82, 0);
      },
      undefined,
      (e) => {
        console.error("Avatar 3D:", e);
        const msg = (e as Error)?.message ?? String(e);
        alFallar(
          /JSON|Unexpected token|<!DOCTYPE|404/i.test(msg)
            ? "No encuentro el archivo public/avatares/vtuber/modelo.vrm (¿lo copiaste con ese nombre exacto?)"
            : `No se pudo cargar el modelo: ${msg}`,
        );
      },
    );

    const reloj = new THREE.Clock();
    let sigParpadeo = 2;
    let parpadeo = 0;
    let id = 0;
    let acumulado = 0;
    const bucle = () => {
      id = requestAnimationFrame(bucle);
      if (document.hidden) return; // ventana oculta: no dibujamos
      const dt = Math.min(reloj.getDelta(), 0.1);
      // Máximo ~30 fotogramas por segundo (a 60 gastaba el doble de CPU/GPU sin que se note).
      acumulado += dt;
      if (acumulado < 1 / 30) return;
      const paso = acumulado;
      acumulado = 0;
      const t = reloj.elapsedTime;
      if (vrm) {
        const { estado: est, hablando: habla } = vivo.current;
        const em = vrm.expressionManager!;
        const [nombre, fuerza] = EXPRESION[est];
        // Suavizamos el cambio de expresión.
        for (const o of OTRAS) {
          const objetivo = o === nombre ? fuerza : 0;
          const actual = em.getValue(o) ?? 0;
          em.setValue(o, actual + (objetivo - actual) * Math.min(1, dt * 8));
        }
        // Parpadeo: dormido = ojos cerrados; si no, cada 3-6 s.
        sigParpadeo -= dt;
        if (sigParpadeo <= 0) { parpadeo = 0.15; sigParpadeo = 3 + Math.random() * 3; }
        parpadeo = Math.max(0, parpadeo - dt);
        em.setValue("blink", est === "dormido" ? 1 : parpadeo > 0 ? 1 : 0);
        // Boca: mientras habla, se abre y cierra (no sigue el audio, es solo un movimiento).
        em.setValue("aa", habla ? (Math.sin(t * 16) * 0.5 + 0.5) * 0.7 : 0);
        // Respiración y cabeza.
        const cabeza = vrm.humanoid.getNormalizedBoneNode("head");
        const pecho = vrm.humanoid.getNormalizedBoneNode("chest") ?? vrm.humanoid.getNormalizedBoneNode("spine");
        if (pecho) pecho.rotation.x = Math.sin(t * 1.6) * 0.015;
        if (cabeza) {
          const inclinar = est === "pensando" ? 0.2 : est === "dormido" ? 0.35 : est === "triste" ? 0.15 : 0;
          cabeza.rotation.z += ((est === "pensando" ? 0.12 : 0) + Math.sin(t * 0.8) * 0.02 - cabeza.rotation.z) * Math.min(1, dt * 5);
          cabeza.rotation.x += (inclinar - cabeza.rotation.x) * Math.min(1, dt * 5);
        }
        vrm.update(paso);
      }
      renderer.render(escena, camara);
    };
    bucle();

    return () => {
      cancelado = true;
      cancelAnimationFrame(id);
      if (vrm) VRMUtils.deepDispose(vrm.scene);
      renderer.dispose();
    };
  }, [alFallar]);

  // ¿Clic o arrastre? Igual que en el robot de píxeles.
  const alPulsar = (e: React.MouseEvent) => {
    if (e.button === 0) pulsacion.current = { x: e.screenX, y: e.screenY };
  };
  const alMover = (e: React.MouseEvent) => {
    const p = pulsacion.current;
    if (p && Math.hypot(e.screenX - p.x, e.screenY - p.y) > 4) {
      pulsacion.current = null;
      getCurrentWindow().startDragging();
    }
  };
  const alSoltar = () => {
    if (pulsacion.current) alHacerClic();
    pulsacion.current = null;
  };

  return (
    <div className="personaje-caja personaje-caja-3d">
      {estado === "alerta" && <span className="exclamacion">!</span>}
      {estado === "dormido" && <span className="zzz">z z</span>}
      <canvas ref={canvas} className="personaje personaje3d" onMouseDown={alPulsar} onMouseMove={alMover} onMouseUp={alSoltar} />
    </div>
  );
}
