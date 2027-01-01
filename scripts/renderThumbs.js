// Run locally after adding featured photos or Studio renders. Cloudflare uses
// static files and ships no image-processing service or native dependencies.
const {
  mkdirSync,
  existsSync,
  statSync,
  readdirSync,
  writeFileSync,
} = require("fs");
const path = require("path");
const sharp = require("sharp");
const products = require("../public/market-index.json");
const palette = require("../data/studio-palette.json");
const pending = [];
function fit(source, target, width, quality, height = width) {
  const input = path.isAbsolute(source) ? source : "public/" + source,
    dest = "public/thumb/" + target;
  if (
    !process.argv.includes("--force") &&
    existsSync(dest) &&
    statSync(dest).mtimeMs >= statSync(input).mtimeMs
  )
    return;
  mkdirSync(path.dirname(dest), { recursive: true });
  pending.push(() =>
    sharp(input)
      .resize(width, height, { fit: "inside", withoutEnlargement: true })
      .webp({ quality, effort: 5, smartSubsample: true })
      .toFile(dest)
  );
}
// Optional local JPEGs for frequently viewed regional cards. Match the
// exact IKEA image identifier so new photos and variants cannot inherit a
// different picture. A missing match falls through to the live product URL.
const photos = process.argv.find((arg) => arg.startsWith("--photos="));
if (photos) {
  const directory = path.resolve(photos.slice("--photos=".length));
  for (const file of readdirSync(directory)) {
    if (!/^\d+_pe\d+_s\d+\.jpg$/.test(file)) continue;
    fit(
      path.join(directory, file),
      "photos/" + file.replace(/\.jpg$/, ".webp"),
      360,
      84
    );
  }
}
for (const { id, image } of products) {
  if (image.startsWith("/featured/"))
    fit(image.slice(1), "featured/" + id + ".webp", 360, 83);
}
for (const id of Object.keys(palette)) {
  fit("studio/pieces/" + id + ".webp", "pieces/" + id + ".webp", 214, 79, 186);
}
for (const room of [
  "living",
  "bedroom",
  "dining",
  "work",
  "decor",
  "storage",
]) {
  fit("furniture/" + room + ".webp", "rooms/" + room + ".webp", 320, 81);
}
fit("ar-room.webp", "ar-room.webp", 600, 84);
fit("discover-room.webp", "discover-room.webp", 640, 84);
async function run() {
  const count = pending.length;
  await Promise.all(
    [1, 2].map(async () => {
      while (pending.length) await pending.pop()();
    })
  );
  if (photos) {
    const keys = readdirSync("public/thumb/photos")
      .filter((f) => /^\d+_pe\d+_s\d+\.webp$/.test(f))
      .map((f) => f.slice(0, -5))
      .sort();
    writeFileSync(
      "data/card-photos.json",
      JSON.stringify(keys, null, 2) + "\n"
    );
  }
  console.log("Updated", count, "responsive images");
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
