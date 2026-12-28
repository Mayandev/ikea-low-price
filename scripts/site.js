const locales = Object.keys(require("../data/locales.json"));
const defaultLocale = "zh-CN";
const origin = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://furniradar.com"
).replace(/\/+$/, "");
if (!/^https:\/\//.test(origin) || new URL(origin).origin !== origin) {
  throw new Error(
    "NEXT_PUBLIC_SITE_URL must be an HTTPS origin without a path"
  );
}
function localPath(locale, path) {
  return locale === defaultLocale
    ? path
    : "/" + locale + (path === "/" ? "" : path);
}
module.exports = { locales, defaultLocale, origin, localPath };
