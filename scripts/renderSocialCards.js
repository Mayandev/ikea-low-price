// Run locally with Playwright + Chromium when the brand or renders change.
// Cards are checked-in assets. A daily build never needs a browser, a font
// download or a network request for a product photograph.
const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const models = require("../data/ar-models.json");
const palette = require("../data/studio-palette.json");
const sizes = require("../data/dimensions.json");
const locales = ["zh-CN", "en", "ja", "de-DE"];
const scenes = {
  home: [
    "IKEA Low Price|宜家低价好物",
    "IKEA Low Price|Find more for less",
    "IKEA Low Price|お手頃なイケア雑貨",
    "IKEA Low Price|Günstige Fundstücke",
  ],
  furniture: [
    "按房间挑选|宜家家具",
    "IKEA furniture|by room",
    "部屋から探す|イケアの家具",
    "IKEA Möbel|nach Raum",
  ],
  studio: [
    "用宜家家具|搭配我的家",
    "Plan a room|with IKEA finds",
    "イケアの家具で|部屋づくり",
    "Ein Raum voller|IKEA Ideen",
  ],
  ar: [
    "宜家家具|放得下吗？",
    "Will it fit?|Try IKEA in AR",
    "置けるかな？|ARで試し置き",
    "Passt das?|IKEA in AR",
  ],
  picks: [
    "宜家好物|本地推荐",
    "Local picks|from IKEA",
    "イケアの|おすすめ商品",
    "IKEA Favoriten|in deiner Nähe",
  ],
  ideas: [
    "按预算搭配|宜家好物",
    "IKEA ideas|on a budget",
    "予算に合わせる|イケアのアイデア",
    "IKEA Ideen|für dein Budget",
  ],
  living: [
    "宜家客厅|家具与灵感",
    "IKEA living room|ideas",
    "イケアの|リビングルーム",
    "Wohnzimmer|mit IKEA",
  ],
  bedroom: [
    "宜家卧室|家具与灵感",
    "IKEA bedroom|ideas",
    "イケアの|ベッドルーム",
    "Schlafzimmer|mit IKEA",
  ],
  work: [
    "宜家书房|家具与灵感",
    "IKEA home office|ideas",
    "イケアの|ホームオフィス",
    "Homeoffice|mit IKEA",
  ],
  dining: [
    "宜家餐厅|家具与灵感",
    "IKEA dining room|ideas",
    "イケアの|ダイニング",
    "Esszimmer|mit IKEA",
  ],
  storage: [
    "宜家收纳|家具与灵感",
    "IKEA storage|ideas",
    "イケアの|収納アイデア",
    "Aufbewahren|mit IKEA",
  ],
  decor: [
    "宜家软装|搭配灵感",
    "IKEA decor|ideas",
    "イケアの|インテリア雑貨",
    "Deko-Ideen|mit IKEA",
  ],
};
const esc = (str) =>
  str.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const media = (name, type = "image/webp") => {
  const file =
    process.env.ROOM_ART && name.startsWith("furniture/")
      ? process.env.ROOM_ART + "/" + name.split("/")[1]
      : "public/" + name;
  return "data:" + type + ";base64," + fs.readFileSync(file).toString("base64");
};
const logo = media("favicon/furniradar.svg", "image/svg+xml");
const font = media("fonts/figtree-latin-v6.woff2", "font/woff2");
const css = `
@font-face{font-family:Figtree;font-style:normal;font-weight:300 900;src:url(${font})}
*{box-sizing:border-box}body{margin:0;color:#101e33;font-family:Figtree,"Noto Sans CJK SC",sans-serif;overflow:hidden}body:lang(ja){font-family:Figtree,"Noto Sans CJK JP",sans-serif}
body{background:linear-gradient(115deg,#fcfdff 3%,#e4efff 97%)}
main{position:relative;width:1200px;height:630px;overflow:hidden}
header,footer,h1,.note{position:absolute;left:70px;display:flex;align-items:center}
header{top:60px;font-size:42px;font-weight:900;letter-spacing:-2.1px;gap:14px}
header img{width:53px;height:53px}
footer{bottom:57px;font-size:30px;color:#1357bd;font-weight:750;gap:15px;letter-spacing:-.8px}
footer svg {width:28px;stroke:currentColor;stroke-width:2.2;fill:none;stroke-linecap:round;stroke-linejoin:round}
h1{margin:0;top:49%;transform:translateY(-50%);font-size:87px;line-height:1.055;font-weight:900;letter-spacing:-.048em;white-space:nowrap;display:block}
:lang(zh-CN) h1,:lang(ja) h1{line-height:1.28;letter-spacing:-.035em}
h1 span{display:block;color:#1357bd}
.hero{position:absolute;object-fit:contain;right:0;width:630px;height:100%;top:0}
.room .hero{object-fit:cover;width:658px;height:100%;object-position:50% 53%;mask-image:linear-gradient(90deg,transparent,#000 22%)}
.room{background:linear-gradient(120deg,#fff,#f9f6f1 55%)}
.wide.room .hero{width:100%;mask-image:linear-gradient(90deg,#0002 0%,#0002 26%,#0004 36%,#000 55%)}
.home,.ideas,.picks{background:#f4f1eb;color:#1f201f}
.ideas{background:#eaf1ed}
.picks{background:#eff3f6}
.home .hero,.ideas .hero,.picks .hero{width:490px;right:65px;top:60px;height:510px;filter:drop-shadow(3px 17px 12px #49331f18)}
.home .hero{width:558px;right:41px}
.picks .hero{mix-blend-mode:multiply;filter:none}
.home h1{font-size:68px}
.ar .hero{width:777px;height:590px;top:22px;right:-48px}
.product{background:linear-gradient(122deg,#fcfdff 0%,#eaf1fb 100%)}
.product .hero{width:560px;height:490px;right:57px;top:64px;filter:drop-shadow(0 28px 15px #20334c21)}
.product:before{content:"";position:absolute;right:64px;top:42px;width:544px;height:544px;border-radius:50%;background:#ffffffa6}
.product:after{content:"";position:absolute;bottom:72px;right:58px;width:555px;height:24px;border-radius:50%;background:#263d6330;filter:blur(17px);z-index:0}
.product h1{font-size:88px;line-height:1;letter-spacing:-.045em}
.product .note{font-size:32px;letter-spacing:-.65px;font-weight:650;gap:15px;white-space:nowrap;color:#364e6e}
.product .note svg{width:40px;stroke:currentColor;fill:none;stroke-width:1.75}
.product h1 small{display:block;font-size:32px;line-height:1.1;letter-spacing:.03em;margin-bottom:15px;color:#1357bd}
`;
async function draw(page, file, scene, language, words, image, size) {
  const product = !!size;
  const [a, b] = words.split("|");
  const kind =
    /^(living|work|bedroom|storage|dining|decor|furniture|studio)$/.test(scene)
      ? "room"
      : "";
  const label = product ? "<small>IKEA · 3D / AR</small>" : "";
  const dimension = product
    ? '<div class="note"><svg viewBox="0 0 32 32"><rect x="2" y="9" width="28" height="14" rx="2"/><path d="M8 9v8M13 9v5M18 9v8M23 9v5"/></svg>' +
      size.join(" × ") +
      " cm</div>"
    : "";
  await page.setContent(`<!doctype html><html lang="${language}"><meta charset="utf-8"><style>${css}</style>
 <body><main class="${kind} ${scene} ${
    process.env.ROOM_ART ? "wide" : ""
  }"><img class="hero" src="${image}"/>
 <header><img src="${logo}"/>FurniRadar</header><h1>${label}${esc(a)}${
    b ? "<span>" + esc(b) + "</span>" : ""
  }</h1>${dimension}
 <footer>furniradar.com <svg viewBox="0 0 24 24"><path d="M5 19 19 5M6 5h13v13"/></svg></footer></main></body></html>`);
  const clear = await page.evaluate(async () => {
    await Promise.all([...document.images].map((img) => img.decode()));
    await document.fonts.ready;
    const h = document.querySelector("h1");
    const note = document.querySelector(".note");
    for (
      let size = parseInt(getComputedStyle(h).fontSize);
      h.offsetWidth > (note ? 484 : 508) && size > 34;

    )
      h.style.fontSize = --size + "px";
    if (note) {
      h.style.top = "45%";
      note.style.top = h.getBoundingClientRect().bottom + 24 + "px";
    }
    const bottom = (note || h).getBoundingClientRect().bottom;
    return (
      h.getBoundingClientRect().right < 595 &&
      h.getBoundingClientRect().top > 126 &&
      bottom < 502
    );
  });
  assert(clear, "Overflow in " + file);
  await page.screenshot({ path: file, quality: 90, type: "jpeg" });
}
async function render() {
  const root = "public/social/";
  fs.mkdirSync(root + "models", { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
    });
    const filter = process.argv.slice(2);
    for (const [key, lines] of Object.entries(scenes)) {
      if (filter.length && !filter.includes(key) && !filter.includes("pages"))
        continue;
      const photo =
        {
          home: "studio/pieces/00488821",
          ideas: "studio/pieces/40646593",
          picks: "featured/40378670",
          ar: "ar-room",
          studio: "furniture/work",
          furniture: "furniture/living",
        }[key] || "furniture/" + key;
      for (const [i, loc] of locales.entries()) {
        await draw(
          page,
          root + key + "-" + loc + ".jpg",
          key,
          loc,
          lines[i],
          key === "picks"
            ? media(photo + ".jpg", "image/jpeg")
            : media(photo + ".webp")
        );
      }
    }
    const done = new Set();
    for (const p of require("../public/market-index.json")) {
      const id = models[p.id];
      if (!palette[id] || done.has(id)) continue;
      done.add(id);
      if (
        filter.length &&
        !filter.includes("models") &&
        !filter.includes(id) &&
        !filter.includes("missing")
      )
        continue;
      const file = root + "models/" + id + ".jpg";
      if (filter.includes("missing") && fs.existsSync(file)) continue;
      const words = p.name.replace(" / ", " /|");
      await draw(
        page,
        file,
        "product",
        "en",
        words,
        media("studio/pieces/" + id + ".webp"),
        sizes[id]
      );
    }
  } finally {
    await browser.close();
  }
}
render().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
