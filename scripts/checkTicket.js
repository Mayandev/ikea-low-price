const assert = require("assert").strict;

// Compare rendered labels with the local quote, never another market's
// promotion or a product's membership in a collection.
module.exports = function checkTicket(fragment, quote, route) {
  const tag = fragment.match(
    /<strong class="price-tag"(?: data-(?:sale|low-price)="true")?>([\s\S]*?)<\/strong>/
  );
  assert(tag, route + " missing local price");
  const sale = !!(quote.lower || quote.expires || quote.member);
  assert.equal(
    tag[0].includes('data-low-price="true"'),
    !!quote.lowPrice && !sale,
    route + " incorrect local low-price ticket"
  );
  assert.equal(
    tag[0].includes('data-sale="true"'),
    sale,
    route + " incorrect sale ticket"
  );
  return tag;
};
