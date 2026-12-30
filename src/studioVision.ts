export type RoomAnalysis = {
  palette: string[];
  brightness: number;
  // A suggested placement in relative photo coordinates, never a measurement.
  centerX: number;
  groundY: number;
  confidence: number;
};

type Color = { l: number; a: number; b: number };
type Pixels = Pick<ImageData, "width" | "height" | "data">;

const centered = { centerX: 0.5, groundY: 0.82, confidence: 0 };
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const linear = Array.from({ length: 256 }, (_, i) => {
  const x = i / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
});

// Fit in OKLab so a shadow on one wall is less likely to crowd out the accents.
function color(r: number, g: number, b: number): Color {
  const l = Math.cbrt(0.41222 * r + 0.53633 * g + 0.05145 * b);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
  const s = Math.cbrt(0.0883 * r + 0.28172 * g + 0.62998 * b);
  return {
    l: 0.21045 * l + 0.79362 * m - 0.00407 * s,
    a: 1.978 * l - 2.42859 * m + 0.45059 * s,
    b: 0.0259 * l + 0.78277 * m - 0.80867 * s,
  };
}

// Catalog swatches and the image palette use opaque, six-digit sRGB hex.
export function swatch(hex: string) {
  const rgb = parseInt(hex.slice(1), 16);
  return color(linear[rgb >> 16], linear[(rgb >> 8) & 255], linear[rgb & 255]);
}

export function distance(p: Color, q: Color) {
  return 0.5 * (p.l - q.l) ** 2 + (p.a - q.a) ** 2 + (p.b - q.b) ** 2;
}

function hex(n: number) {
  return Math.round(n).toString(16).padStart(2, "0");
}

// Small, deterministic k-means fit per image. Farthest-first seeds capture
// accents; tiny clusters and near-duplicates are discarded after convergence.
function palette(pixels: Color[], data: Uint8ClampedArray) {
  const centers = [pixels[Math.floor(pixels.length / 2)]];
  const best = new Float32Array(pixels.length).fill(Infinity);
  while (centers.length < 7) {
    const last = centers[centers.length - 1];
    let far = 0;
    for (let i = 0; i < pixels.length; i++) {
      best[i] = Math.min(best[i], distance(pixels[i], last));
      if (best[i] > best[far]) far = i;
    }
    if (best[far] < 0.0036) break;
    centers.push(pixels[far]);
  }

  const empty = () => ({ l: 0, a: 0, b: 0, red: 0, green: 0, blue: 0, n: 0 });
  let groups = centers.map(empty);
  for (let pass = 0; pass < 10; pass++) {
    groups = centers.map(empty);
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i];
      let nearest = 0;
      let error = Infinity;
      for (let j = 0; j < centers.length; j++) {
        const d = distance(p, centers[j]);
        if (d < error) {
          nearest = j;
          error = d;
        }
      }
      const c = groups[nearest];
      c.l += p.l;
      c.a += p.a;
      c.b += p.b;
      c.red += data[i * 4];
      c.green += data[i * 4 + 1];
      c.blue += data[i * 4 + 2];
      c.n++;
    }
    let shift = 0;
    groups.forEach((c, j) => {
      if (!c.n) return;
      c.l /= c.n;
      c.a /= c.n;
      c.b /= c.n;
      shift = Math.max(shift, distance(c, centers[j]));
      centers[j] = c;
    });
    if (shift < 0.000001) break;
  }

  const selected: typeof groups = [];
  for (const c of groups.sort((a, b) => b.n - a.n)) {
    if (c.n < pixels.length * 0.015 || selected.length === 5) break;
    if (selected.every((p) => distance(c, p) >= 0.0036)) selected.push(c);
  }
  return selected.map(
    (c) => "#" + hex(c.red / c.n) + hex(c.green / c.n) + hex(c.blue / c.n)
  );
}

function placement(pixels: Color[], w: number, h: number) {
  if (w < 16 || h < 16) return centered;
  const contrast = (i: number, j: number) =>
    clamp((Math.sqrt(distance(pixels[i], pixels[j])) - 0.012) / 0.12);

  // A long, roughly horizontal change in the lower half often marks the base
  // of the wall. Require broad support above the texture of surrounding rows.
  let seam = 0;
  let strength = 0;
  for (const tilt of [-0.15, -0.075, 0, 0.075, 0.15]) {
    for (let y = Math.ceil(0.46 * h); y <= 0.8 * h; y++) {
      let support = 0;
      for (let x = 0; x < w; x++) {
        const i = Math.round(y + tilt * h * (x / w - 0.5)) * w + x;
        const edge = contrast(i - w, i);
        const texture = (contrast(i - 2 * w, i - w) + contrast(i, i + w)) / 2;
        support += edge - texture;
      }
      const score = support / w;
      if (score > strength) {
        seam = y / h;
        strength = score;
      }
    }
  }

  // Compare similarly sized lower regions. Short and long gradients pick up
  // busy textures and the sides of objects, including those of similar luma.
  const busy = new Float32Array(w);
  const start = Math.floor(h * 0.36);
  const end = Math.ceil(h * 0.89);
  for (let x = 0; x < w; x++) {
    for (let y = start; y < end; y++) {
      const i = y * w + x;
      const left = i - Math.min(3, x);
      const right = i + Math.min(3, w - x - 1);
      busy[x] += contrast(left, right) + contrast(i, i - w) + contrast(i, left);
    }
    busy[x] /= 3 * (end - start);
  }
  let centerX = 0.5;
  let low = Infinity;
  let high = 0;
  for (let step = 6; step <= 14; step++) {
    const mid = step / 20;
    let penalty = 0;
    let weight = 0;
    for (let x = 0; x < w; x++) {
      const d = Math.abs((x + 0.5) / w - mid);
      const importance = clamp((0.3 - d) / 0.12);
      penalty += busy[x] * importance;
      weight += importance;
    }
    const score = penalty / weight + 0.25 * (mid - 0.5) ** 2;
    if (score < low) {
      centerX = mid;
      low = score;
    }
    high = Math.max(high, score);
  }
  const vertical = clamp((strength - 0.16) / 0.36);
  const horizontal = clamp((high - low - 0.015) / 0.15);
  return {
    centerX: horizontal ? centerX : 0.5,
    groundY:
      0.82 + vertical * (Math.min(0.9, Math.max(0.68, seam + 0.14)) - 0.82),
    confidence: Math.max(vertical, horizontal),
  };
}

// Input is the small, opaque sRGB thumbnail produced below.
export function analyzePixels({ width, height, data }: Pixels): RoomAnalysis {
  if (
    !Number.isInteger(width) ||
    width < 1 ||
    !Number.isInteger(height) ||
    height < 1 ||
    data.length !== width * height * 4
  )
    throw new Error("Invalid image");
  const pixels: Color[] = [];
  let luma = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2];
    pixels.push(color(linear[r], linear[g], linear[b]));
    luma += 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  return {
    palette: palette(pixels, data),
    brightness: clamp(luma / (255 * pixels.length)),
    ...placement(pixels, width, height),
  };
}

export function analyzeRoom(
  source: HTMLImageElement | HTMLCanvasElement
): RoomAnalysis {
  // Normalize both axes independently. Only these 6,912 samples enter the fit,
  // even for large portrait images. Nothing is written to storage or sent out.
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 72;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return analyzePixels(ctx.getImageData(0, 0, canvas.width, canvas.height));
}
