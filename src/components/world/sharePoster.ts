import qrCode from "qrcode-generator";
import type { ShareItems } from "./ShareDialog";

async function asset(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

// A clean, device-local shopping card. The studio canvas may contain a
// private photo or room scan. Do not read it, even to make a thumbnail.
export async function sharePoster(
  title: string,
  link: string,
  items: ShareItems,
  caption: string
) {
  const [logo, ...pieces] = await Promise.all([
    asset("/favicon/furniradar.svg"),
    ...items.rows.flatMap((row) => (row.render ? [asset(row.render)] : [])),
  ]);
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  const rows = items.rows;
  const footer = 682 + rows.length * 77;
  canvas.height = footer + 290;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const panel = ctx.createLinearGradient(0, 0, 1080, 580);
  panel.addColorStop(0, "#f2f7ff");
  panel.addColorStop(1, "#fff3e8");
  ctx.fillStyle = panel;
  ctx.fillRect(0, 0, 1080, 566);
  ctx.drawImage(logo, 59, 54, 56, 56);
  const text = (
    s: string,
    x: number,
    y: number,
    size: number,
    weight: number,
    color: string,
    width: number
  ) => {
    ctx.font = weight + " " + size + "px Figtree, system-ui, sans-serif";
    ctx.fillStyle = color;
    ctx.fillText(s, x, y, width);
  };
  text("FurniRadar", 129, 97, 44, 900, "#101e33", 380);
  text(title, 60, 196, 56, 850, "#101e33", 960);
  const slot = 980 / pieces.length;
  for (const [i, p] of pieces.entries()) {
    const scale = Math.min((slot - 12) / p.naturalWidth, 269 / p.naturalHeight);
    const w = p.naturalWidth * scale,
      h = p.naturalHeight * scale;
    ctx.save();
    ctx.shadowColor = "#15253622";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 11;
    ctx.drawImage(p, 50 + i * slot + (slot - w) / 2, 513 - h, w, h);
    ctx.restore();
  }
  rows.forEach(({ name, price, ticket }, i) => {
    const y = 645 + i * 77;
    text(String(i + 1).padStart(2, "0"), 60, y, 28, 700, "#69798e", 52);
    text(name, 138, y, 36, 800, "#101e33", 571);
    ctx.textAlign = "right";
    if (ticket) {
      ctx.font = "900 36px Figtree, system-ui, sans-serif";
      const width = Math.ceil(Math.min(260, ctx.measureText(price).width)) + 24;
      ctx.fillStyle = "#e00000";
      ctx.fillRect(1024 - width, y - 32, width, 49);
      ctx.fillStyle = "#ffda00";
      ctx.fillRect(1020 - width, y - 36, width, 49);
      text(price, 1008, y, 36, 900, "#101010", 260);
    } else {
      text(price, 1020, y, 36, 800, "#101e33", 290);
    }
    ctx.textAlign = "left";
    ctx.fillStyle = "#e0e9f2";
    ctx.fillRect(60, y + 26, 960, 2);
  });
  const code = qrCode(0, "M");
  code.addData(link);
  code.make();
  const n = code.getModuleCount(),
    k = Math.floor(216 / n);
  ctx.fillStyle = "#101e33";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (code.isDark(y, x))
        ctx.fillRect(1020 - k * (n - x), footer + 15 + k * y, k, k);
  text(items.total, 60, footer + 61, 64, 900, "#101e33", 669);
  text(caption, 60, footer + 137, 32, 650, "#3f516a", 663);
  text("furniradar.com", 60, footer + 199, 35, 800, "#1156c3", 542);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Image unavailable"))),
      "image/jpeg",
      0.94
    )
  );
}
