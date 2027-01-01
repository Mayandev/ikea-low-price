// Shared between the Worker (unhydrated cards) and Next Head.
export const currencies = {
  cn: "CNY",
  us: "USD",
  gb: "GBP",
  de: "EUR",
  jp: "JPY",
  au: "AUD",
};
export const rooms = {
  lounge: "living",
  bedroom: "bedroom",
  work: "work",
  dining: "dining",
  storage: "storage",
};
function price(locale, market, amount) {
  if (!Number.isFinite(amount) || amount <= 0) return "";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currencies[market],
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}
export function productLead(locale, market, offer) {
  const money =
    offer.member || offer.expires || offer.unit
      ? ""
      : price(locale, market, offer.price);
  return ["IKEA " + market.toUpperCase(), money].filter(Boolean).join(" · ");
}
export function roomLead(locale, market, total, names) {
  return [
    market.toUpperCase(),
    price(locale, market, total),
    names.join(" + "),
  ].join(" · ");
}
export function roomImage(locale, intent) {
  return (
    "https://furniradar.com/social/" + rooms[intent] + "-" + locale + ".jpg"
  );
}
