const { test } = require("node:test");
const assert = require("assert").strict;
const { createFirstPaint } = require("./firstPaint");

const globalPath = "/_next/static/css/a1.css";
const pagePath = "/_next/static/css/a2.css";
const globalLink = `<link rel="stylesheet" href="${globalPath}" data-n-g=""/>`;
const head = `<head><link rel="canonical" href="https://furniradar.com/"/><link rel="preload" href="${globalPath}" as="style"/>${globalLink}`;
const page = `<link rel="preload" href="${pagePath}" as="style"/><link rel="stylesheet" href="${pagePath}" data-n-p=""/>`;
const body = '</head><body><div class="card main"></div></body>';
const sheet = [
  '@font-face{font-family:Test;src:url("/fonts/t.woff2")}',
  "body{margin:0}.absent{width:1px}.card:hover{display:flex}",
  "@media(min-width:1px){.absent,.main>div{color:red}}",
  ".sm\\:grid{display:grid}.main-item{display:none}",
].join("");

test("keeps matching and ambiguous rules, preloads the full sheet with a no-script fallback", () => {
  const render = createFirstPaint(() => sheet);
  const html = render(head + body);
  assert(html.startsWith(head.replace(globalLink, "")));
  assert(html.endsWith(body));
  assert(
    html.includes(
      sheet
        .replace(".absent{width:1px}", "")
        .replace(".main-item{display:none}", "")
    )
  );
  assert(html.includes(`<noscript>${globalLink}</noscript>`));
  assert(html.includes('media="print" onload='));
  const next = render(head + body.replace("card main", "absent"));
  assert(next.includes(".absent{width:1px}"));
  assert(!next.includes(".card:hover"));
});

test("preserves complete page styles and Next's navigation marker without a redundant preload", () => {
  const render = createFirstPaint((href) =>
    href === pagePath ? ".dialog{color:blue}" : sheet
  );
  const marker = '<noscript data-n-css=""></noscript>';
  const html = render(head + page + marker + body);
  assert(
    html.includes(
      `<style data-n-href="${pagePath}">.dialog{color:blue}</style>${marker}`
    )
  );
  assert.equal(html.split(pagePath).length, 2);
});

test("rejects unsafe assets and unexpected framework markup", () => {
  for (const css of [
    "</STYLE>",
    "@import '/style.css';",
    ".a{background:url(../a.jpg)}",
  ])
    assert.throws(() => createFirstPaint(() => css)(head + body));
  const render = createFirstPaint(() => sheet);
  assert.throws(() =>
    render(head.replaceAll(globalPath, "/../secret.css") + body)
  );
  assert.throws(() => render(head.replace(globalLink, "") + body));
});
