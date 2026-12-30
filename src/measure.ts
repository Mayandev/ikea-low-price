import type { Axis } from "./fit";

export type Point = { x: number; y: number; z: number };

// Hit-test positions are local-space metres. Keep a short run of nearby
// samples so a moving phone or a sudden plane change cannot set an endpoint.
export function stableHit(samples: Point[], point?: Point): Point | undefined {
  if (!point || ![point.x, point.y, point.z].every(Number.isFinite)) {
    samples.length = 0;
    return;
  }
  const count = 7;
  samples.push(point);
  if (samples.length > count) samples.shift();
  if (
    samples.length < count ||
    samples.some(
      (p) => Math.hypot(p.x - point.x, p.y - point.y, p.z - point.z) > 0.015
    )
  )
    return;
  const mean = (k: keyof Point) =>
    samples.reduce((sum, p) => sum + p[k], 0) / count;
  return { x: mean("x"), y: mean("y"), z: mean("z") };
}

// Never use a space diagonal as available width. Use the horizontal span
// or vertical rise, reject misaligned points, and round down to whole cm.
export function spanCm(axis: Axis, a: Point, b: Point) {
  const rise = Math.abs(b.y - a.y);
  const run = Math.hypot(b.x - a.x, b.z - a.z);
  const [distance, offset] = axis === "h" ? [rise, run] : [run, rise];
  if (!(offset <= Math.min(0.04, distance * 0.1))) return;
  const cm = Math.floor(distance * 100 + 1e-6);
  return cm >= 1 && cm <= 9999 ? cm : undefined;
}

// Only the handheld, screen-based WebXR APIs needed by the ruler.
type Space = EventTarget;
type XRView = {
  projectionMatrix: Float32Array;
  transform: { inverse: { matrix: Float32Array } };
};
type Source = { cancel: () => void };
type Layer = { framebuffer: WebGLFramebuffer };
type Frame = {
  getViewerPose: (
    space: Space
  ) => { views: XRView[]; emulatedPosition: boolean } | null;
  getHitTestResults: (source: Source) => {
    getPose: (space: Space) => { transform: { position: Point } } | null;
  }[];
};
type Session = EventTarget & {
  domOverlayState?: { type: string };
  requestReferenceSpace: (type: "local" | "viewer") => Promise<Space>;
  requestHitTestSource: (o: { space: Space }) => Promise<Source>;
  updateRenderState: (o: { baseLayer: Layer }) => void;
  requestAnimationFrame: (fn: (time: number, frame: Frame) => void) => number;
  end: () => Promise<void>;
};
type XR = {
  isSessionSupported: (type: "immersive-ar") => Promise<boolean>;
  requestSession: (
    type: "immersive-ar",
    options: {
      requiredFeatures: string[];
      domOverlay: { root: HTMLElement };
    }
  ) => Promise<Session>;
};
const xr = () => (navigator as { xr?: XR }).xr;
export async function canMeasure() {
  if (!window.isSecureContext || !("XRWebGLLayer" in window)) return false;
  try {
    return !!(await xr()?.isSessionSupported("immersive-ar"));
  } catch {
    return false;
  }
}

// Project the two real-world pins onto the AR DOM overlay. WebXR matrices
// are column-major. Screen percentages stay aligned across device rotations.
export function project(view: XRView, p: Point) {
  const v = view.transform.inverse.matrix;
  const row = (i: number) =>
    v[i] * p.x + v[i + 4] * p.y + v[i + 8] * p.z + v[i + 12];
  const x = row(0),
    y = row(1),
    z = row(2);
  const m = view.projectionMatrix;
  const clip = (i: number) =>
    m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12];
  const w = clip(3);
  if (w <= 0) return;
  return { x: (1 + clip(0) / w) * 50 + "%", y: (1 - clip(1) / w) * 50 + "%" };
}

export function startMeasurement(
  root: HTMLElement,
  signal: AbortSignal,
  onFrame: (view?: XRView, point?: Point) => void,
  reset: () => void,
  done: (error?: "measureDenied" | "measureUnavailable") => void
) {
  let session: Session | undefined;
  let source: Source | undefined;
  let stopped = false;
  const canvas = document.createElement("canvas");

  function stop(error?: "measureDenied" | "measureUnavailable", ended = false) {
    if (stopped) return;
    stopped = true;
    window.removeEventListener("pagehide", cancel);
    signal.removeEventListener("abort", cancel);
    if (!ended) {
      source?.cancel();
      session?.end().catch(() => undefined);
    }
    if (!signal.aborted) done(error);
  }
  const cancel = () => stop();
  window.addEventListener("pagehide", cancel);
  signal.addEventListener("abort", cancel, { once: true });

  async function enter() {
    const device = xr();
    if (!device) return stop("measureUnavailable");
    const current = await device.requestSession("immersive-ar", {
      requiredFeatures: ["hit-test", "dom-overlay"],
      domOverlay: { root },
    });
    // An OS permission prompt can outlive the fit form.
    if (stopped) return current.end();
    session = current;
    current.addEventListener("end", () => stop(undefined, true), {
      once: true,
    });
    if (!current.domOverlayState) return stop("measureUnavailable");

    const gl = canvas.getContext("webgl2", { alpha: true }) as
      | (WebGL2RenderingContext & { makeXRCompatible: () => Promise<void> })
      | null;
    if (!gl) return stop("measureUnavailable");
    await gl.makeXRCompatible();
    if (stopped) return;
    const { XRWebGLLayer } = window as typeof window & {
      XRWebGLLayer: new (session: Session, gl: WebGL2RenderingContext) => Layer;
    };
    const layer = new XRWebGLLayer(current, gl);
    current.updateRenderState({ baseLayer: layer });
    const [local, viewer] = await Promise.all([
      current.requestReferenceSpace("local"),
      current.requestReferenceSpace("viewer"),
    ]);
    if (stopped) return;
    const hits = await current.requestHitTestSource({ space: viewer });
    if (stopped) return;
    source = hits;
    // A reference-space reset invalidates already pinned coordinates.
    local.addEventListener("reset", reset, { signal });
    canvas.addEventListener(
      "webglcontextlost",
      () => stop("measureUnavailable"),
      { signal }
    );
    function draw(_: number, frame: Frame) {
      if (stopped || !gl) return;
      try {
        // Leave the compositor's camera feed visible under our DOM guides.
        gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        const pose = frame.getViewerPose(local);
        const view = pose?.emulatedPosition ? undefined : pose?.views[0];
        const point =
          view &&
          frame.getHitTestResults(hits)[0]?.getPose(local)?.transform.position;
        onFrame(view, point);
        current.requestAnimationFrame(draw);
      } catch {
        stop("measureUnavailable");
      }
    }
    current.requestAnimationFrame(draw);
  }
  enter().catch((e) =>
    stop(
      e?.name === "NotAllowedError" || e?.name === "SecurityError"
        ? "measureDenied"
        : "measureUnavailable"
    )
  );
}
