const assert = require("assert").strict;
const postcss = require("postcss");

// Only omit a rule when every selector requires an absent, unescaped
// leading class. Keep the original cascade, media queries and font faces.
function criticalRules(sheet, html) {
  const classes = new Set();
  for (const [, names] of html.matchAll(/\sclass="([^"]*)"/g)) {
    for (const name of names.split(/\s+/)) classes.add(name);
  }
  const subset = sheet.clone();
  subset.walkRules((rule) => {
    if (
      rule.selectors.every((selector) => {
        const match = /^\.([\w-]+)(?=$|[\s.:#>~+\[])/.exec(selector);
        return match && !classes.has(match[1]);
      })
    )
      rule.remove();
  });
  subset.walkAtRules((rule) => {
    if (rule.nodes?.length === 0) rule.remove();
  });
  return subset.toString();
}

function createFirstPaint(readAsset) {
  const sheets = new Map();
  function load(href) {
    assert(/^\/_next\/static\/css\/[a-f0-9]+\.css$/.test(href), href);
    if (!sheets.has(href)) {
      const css = readAsset(href);
      assert(css && !/<\/style|@import/i.test(css), href);
      // Relative URLs would resolve against the document after inlining.
      for (const [, url] of css.matchAll(/url\(\s*["']?([^"')]+)/gi))
        assert(/^(\/|data:|https:)/i.test(url), url);
      sheets.set(href, postcss.parse(css));
    }
    return sheets.get(href);
  }

  return function firstPaint(html) {
    const end = html.indexOf("</head>");
    assert(end > 0);
    let head = html.slice(0, end);
    const links = /<link rel="stylesheet" href="([^"]+)" data-n-([gp])=""\/>/g;
    const styles = [...head.matchAll(links)];
    assert.equal(styles.filter(([, , type]) => type === "g").length, 1);
    for (const [link, href, type] of styles) {
      const sheet = load(href);
      if (type === "g") {
        // Keep the preload and the cacheable full sheet for interactions
        // and later routes. Browsers without scripts use the original link.
        const css = criticalRules(sheet, html);
        const asyncLink = link.replace(
          "/>",
          ` media="print" onload="this.onload=null;this.media='all';document.getElementById('critical-css').remove()"/>`
        );
        head = head.replace(
          link,
          () =>
            `<style id="critical-css">${css}</style>${asyncLink}<noscript>${link}</noscript>`
        );
      } else {
        // Next 12 switches styles with data-n-href on client navigation.
        // Inline the complete page module so it can also be re-enabled.
        head = head.replace(
          `<link rel="preload" href="${href}" as="style"/>`,
          ""
        );
        head = head.replace(
          link,
          () => `<style data-n-href="${href}">${sheet}</style>`
        );
      }
    }
    return head + html.slice(end);
  };
}

module.exports = { createFirstPaint };
