import type { layout } from "@/ar";

// Use the pinned standalone bundle instead of shipping Three.js to every page.
let script: Promise<void> | undefined;
async function loadViewer() {
  if (script) return script;
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl || !window.customElements) throw Error("WebGL2 unavailable");
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  if (customElements.get("model-viewer")) return;
  script = new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    const timeout = window.setTimeout(fail, 20000);
    function fail() {
      window.clearTimeout(timeout);
      el.remove();
      script = undefined;
      reject(Error("Viewer unavailable"));
    }
    el.type = "module";
    el.src =
      "/ar/viewer/model-viewer-" +
      process.env.NEXT_PUBLIC_VIEWER_VERSION +
      ".min.js";
    el.onerror = fail;
    el.onload = () => {
      window.clearTimeout(timeout);
      if (customElements.get("model-viewer")) resolve();
      else fail();
    };
    document.head.appendChild(el);
  });
  return script;
}

export type Model = HTMLElement & {
  cameraOrbit: string;
  cameraTarget: string;
  fieldOfView: string;
  canActivateAR: boolean;
  activateAR(): Promise<void>;
  getDimensions(): { x: number; y: number; z: number };
  updateFraming(): Promise<void>;
  jumpCameraToGoal(): void;
};

export function resetView(model: Model) {
  model.cameraOrbit = model.getAttribute("camera-orbit")!;
  model.cameraTarget = "auto auto auto";
  model.fieldOfView = "auto";
  model.jumpCameraToGoal();
}

type Scene = ReturnType<typeof layout>;
export async function createModel({ parts }: Scene, alt: string) {
  await loadViewer();
  const model = document.createElement("model-viewer") as Model;
  const single = parts.length === 1;
  const attributes = {
    src: parts[0].path + ".glb",
    alt,
    ar: "",
    // Scene Viewer accepts just one GLB. Keep groups intact in WebXR or
    // export the whole scene locally for Quick Look instead.
    "ar-modes": single ? "webxr scene-viewer quick-look" : "webxr quick-look",
    "ar-scale": "fixed",
    "ar-placement": "floor",
    "camera-controls": "",
    "camera-orbit": single ? "32deg 67deg 110%" : "22deg 72deg 96%",
    "shadow-intensity": "1",
    "shadow-softness": "0.58",
    // Preserve shelf edges on white models under the neutral studio lights.
    exposure: parts.some(({ path }) =>
      /models\/(10483880|20307867|10613909|00471222|70471092|00625521|90631400)$/.test(
        path
      )
    )
      ? "0.64"
      : "0.9",
    "interaction-prompt": "none",
    "touch-action": "pan-y",
    loading: "eager",
  };
  for (const [key, value] of Object.entries(attributes))
    model.setAttribute(key, value);
  if (single) model.setAttribute("ios-src", parts[0].path + ".usdz");
  for (const part of parts.slice(1)) {
    const child = document.createElement("extra-model");
    child.setAttribute("src", part.path + ".glb");
    child.setAttribute("offset", part.offset);
    model.appendChild(child);
  }
  // The accessible, localized AR action is outside the viewer.
  const slot = document.createElement("span");
  slot.slot = "ar-button";
  slot.hidden = true;
  model.appendChild(slot);
  return model;
}

// A failed extra-model must never leave a plausible but incomplete preview.
export function matches(model: Model, { size }: Scene) {
  const { x, y, z } = model.getDimensions();
  return (
    Math.abs(x * 100 - size.w) < 0.05 &&
    Math.abs(y * 100 - size.h) < 0.05 &&
    Math.abs(z * 100 - size.d) < 0.05
  );
}
