const assert = require("assert").strict;

// Netlify's ranked homepage redirects directly to /. Check the server response
// so a phrase in a script, an image URL or a GitHub link cannot mask a regression.
module.exports = function checkLowPrice(path, html) {
  if (!["/", "/en", "/cn"].includes(path)) return;
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1] || "";
  if (path === "/")
    assert.equal(title, "IKEA Low Price Products | 宜家低价好物");
  assert.match(title, /\bIKEA Low Price\b/, path + " missing Low Price title");
  assert(html.includes('property="og:title" content="' + title + '"'), path);
  const hero =
    html.match(
      /<main\b[^>]*>\s*<(?:section|header)\b[^>]*>([\s\S]*?)<\/(?:section|header)>/
    )?.[1] || "";
  assert.match(
    hero.replace(/<[^>]*>/g, ""),
    /\bIKEA Low Price\b/,
    path + " missing Low Price in the page heading or introduction"
  );
};
