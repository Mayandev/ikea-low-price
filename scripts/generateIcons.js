// Run node scripts/generateIcons.js after changing the master SVG.
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const root = path.resolve(__dirname, "../public/favicon");
const svg = fs.readFileSync(path.join(root, "furniradar.svg"), "utf8");
const save = (file, bytes) => fs.writeFileSync(path.join(root, file), bytes);

function png(size, background) {
  const image = sharp(Buffer.from(svg), { density: 1152 }).resize(size, size);
  if (background) image.flatten({ background });
  return image.png().toBuffer();
}

async function generate() {
  // Safari uses the silhouette, so leave the space around the chair clear.
  save(
    "safari-pinned-tab.svg",
    svg
      .replace(/ *<rect[^>]+\/>\n/, "")
      .replace(/fill="#[^"]+"/g, 'fill="black"')
  );
  await Promise.all(
    [192, 256, 512].map(async (n) =>
      save(`android-chrome-${n}x${n}.png`, await png(n))
    )
  );
  save("apple-touch-icon.png", await png(180, "#1156c3"));
  save("mstile-150x150.png", await png(150, "#1156c3"));

  // Store the PNGs in one ICO so browsers can select the closest pixel size.
  const sizes = [16, 32, 48];
  const header = Buffer.alloc(6 + sizes.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  const parts = [header];
  let offset = header.length;
  for (const [i, n] of sizes.entries()) {
    const data = await png(n);
    save(`favicon-${n}x${n}.png`, data);
    const entry = 6 + i * 16;
    header[entry] = header[entry + 1] = n;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    parts.push(data);
    offset += data.length;
  }
  const ico = Buffer.concat(parts);
  save("favicon.ico", ico);
  save("../favicon.ico", ico);
}

generate().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
