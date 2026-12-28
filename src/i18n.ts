import { useRouter } from "next/router";
import { markets, Offer, Meta, Product } from "@/world";
import { labels } from "@/labels";
import locales from "../data/locales.json";
import { siteUrl } from "@/const";

type Language = keyof typeof locales;
export const languages = Object.keys(locales) as Language[];
export { locales };
const columns = { "zh-CN": 0, en: 1, ja: 2, "de-DE": 3 } as const;
export function pageUrl(locale: Language, path: string) {
  return (
    siteUrl +
    (locale === "zh-CN" ? path : "/" + locale + (path === "/" ? "" : path))
  );
}

// Columns: Simplified Chinese, English, Japanese, German.
const messages = {
  brand: [
    "宜家低价好物",
    "IKEA Price Finder",
    "イケア価格ナビ",
    "IKEA Preisfinder",
  ],
  discover: ["发现好物", "Explore", "商品を探す", "Entdecken"],
  compare: ["跨国比价", "Compare prices", "価格比較", "Preisvergleich"],
  saved: ["我的收藏", "Saved", "お気に入り", "Merkliste"],
  nav: ["主导航", "Main menu", "メインメニュー", "Hauptmenü"],
  language: ["切换语言", "Language", "言語", "Sprache"],
  search: ["搜索", "Search", "検索", "Suchen"],
  placeholder: [
    "搜索商品、系列或货号",
    "Product, series or item number",
    "商品名・シリーズ・商品番号",
    "Produkt, Serie oder Artikelnr.",
  ],
  directory: ["商品目录", "Categories", "カテゴリー", "Kategorien"],
  snapshot: [
    "宜家低价专区快照",
    "IKEA low prices",
    "イケアの低価格商品",
    "IKEA Tiefpreise",
  ],
  rates: [
    "欧洲央行汇率",
    "ECB exchange rates",
    "欧州中央銀行の為替レート",
    "EZB-Wechselkurse",
  ],
  disclaimer: [
    "独立选购工具，与 IKEA 无隶属关系。价格及库存以当地官网为准。",
    "Independent site, unaffiliated with IKEA. Check local prices and availability on IKEA’s website.",
    "当サイトはイケアとは関係のない独立したサイトです。最新の価格・在庫は各国の公式サイトでご確認ください。",
    "Unabhängige Seite ohne Verbindung zu IKEA. Aktuelle Preise und Verfügbarkeit findest du bei IKEA im jeweiligen Land.",
  ],
  save: ["收藏", "Save", "お気に入りに追加", "Merken"],
  remove: [
    "取消收藏",
    "Remove from saved",
    "お気に入りから削除",
    "Von der Merkliste entfernen",
  ],
  countries: ["{0} 国比价", "{0} markets", "{0}か国", "{0} Länder"],
  from: ["起", "from", "〜", "ab"],
  jp: ["日本", "Japan", "日本", "Japan"],
  us: ["美国", "USA", "アメリカ", "USA"],
  gb: ["英国", "UK", "イギリス", "UK"],
  de: ["德国", "Germany", "ドイツ", "Deutschland"],
  au: ["澳大利亚", "Australia", "オーストラリア", "Australien"],
  global: ["全球", "Global", "世界", "Weltweit"],
  market: ["切换市场", "Choose market", "国を選択", "Land wählen"],
  homeTitle: [
    "IKEA Low Price Products | 宜家低价好物",
    "IKEA Low Price Products | Compare prices in 5 countries",
    "世界のイケア低価格商品｜イケアの価格比較",
    "IKEA-Preise weltweit | Günstige IKEA-Produkte",
  ],
  hero: ["全球宜家", "IKEA Low Price ", "世界のイケア", "IKEA-Preise "],
  highlight: ["低价好物", "Products", "低価格商品", "weltweit"],
  marketHero: ["{0}宜家", "IKEA finds · ", "イケア（{0}）", "IKEA-Preise · "],
  marketHighlight: ["低价好物", "{0}", "低価格商品", "{0}"],
  homeDescription: [
    "用 IKEA Low Price Products 比较 5 国 {0} 款宜家商品的价格。",
    "Compare local prices for {0} IKEA products across 5 countries.",
    "5か国のイケアの低価格商品{0}点を比較できます。",
    "Vergleiche {0} günstige IKEA-Produkte aus 5 Ländern.",
  ],
  marketDescription: [
    "收录宜家{0}站低价专区的 {1} 款商品，查看当地售价与人民币参考价。",
    "Browse {1} low-priced products from IKEA {0}. See local prices and USD estimates.",
    "イケア（{0}）の低価格商品{1}点を現地価格と日本円でチェック。",
    "Entdecke {1} günstige Produkte bei IKEA {0} mit Preisen in Landeswährung und Euro.",
  ],
  compareDescription: [
    "对比 {0} 款同货号商品的当地标价，按人民币参考价从低到高排列。",
    "Compare local prices for {0} IKEA products by item number. The lowest USD equivalent comes first.",
    "同じ商品番号で各国のイケア商品{0}点を比較。日本円に換算した価格が安い順に表示します。",
    "Vergleiche die Preise für {0} IKEA-Produkte anhand der Artikelnummer. Der günstigste Preis in Euro steht zuerst.",
  ],
  savedDescription: [
    "你在此浏览器收藏的宜家好物。",
    "IKEA products saved in this browser.",
    "このブラウザに保存したイケアの商品です。",
    "Deine in diesem Browser gespeicherten IKEA-Produkte.",
  ],
  compareTitle: [
    "宜家跨国比价｜各国同款商品价格",
    "Compare IKEA prices by country | International price comparison",
    "イケアの海外価格比較｜国別の販売価格",
    "IKEA-Preisvergleich nach Ländern | Internationale Preise",
  ],
  suffix: [
    "｜IKEA 低价商品与价格对比",
    " | Low prices by country",
    "｜イケアの価格比較",
    " | Günstige IKEA-Produkte",
  ],
  featured: ["精选推荐", "Featured", "おすすめ", "Empfohlen"],
  low: ["价格从低到高", "Lowest price", "価格の安い順", "Preis aufsteigend"],
  high: ["价格从高到低", "Highest price", "価格の高い順", "Preis absteigend"],
  most: ["比价市场最多", "Most markets", "国数の多い順", "Meiste Länder"],
  sort: ["排序方式", "Sort by", "並べ替え", "Sortieren"],
  results: ["{0} 款商品", "Results: {0}", "{0}件", "{0} Treffer"],
  loading: ["正在加载…", "Loading…", "読み込み中…", "Lädt…"],
  sorted: [
    "按人民币参考价排序",
    "Sorted by USD price",
    "円換算で並べ替え",
    "Nach Europreis sortiert",
  ],
  clear: ["清除筛选", "Clear filters", "条件をクリア", "Filter löschen"],
  failed: [
    "完整商品列表加载失败",
    "Could not load all products",
    "商品を読み込めませんでした",
    "Produkte konnten nicht geladen werden",
  ],
  retry: ["重新加载", "Try again", "再試行", "Erneut laden"],
  empty: [
    "还没有收藏",
    "No saved products yet",
    "お気に入りはまだありません",
    "Deine Merkliste ist leer",
  ],
  noResults: [
    "没有找到匹配的商品",
    "No matching products",
    "該当する商品がありません",
    "Keine passenden Produkte",
  ],
  viewAll: [
    "查看全部商品",
    "View all products",
    "すべての商品を見る",
    "Alle Produkte anzeigen",
  ],
  more: ["加载更多", "Load more", "もっと見る", "Mehr anzeigen"],
  item: ["货号", "Item no.", "商品番号", "Artikelnr."],
  checked: ["{0} 采集", "Checked {0}", "{0} 取得", "Stand {0}"],
  price: ["当地售价", "Local price", "現地価格", "Preis vor Ort"],
  sameItem: [
    "同货号比价",
    "Prices for this item",
    "同じ商品番号の価格比較",
    "Preise für diesen Artikel",
  ],
  productTitle: [
    "{0} {1} 价格｜宜家低价好物",
    "IKEA {0} ({1}) | Price history",
    "イケア {0}（{1}）の価格推移",
    "IKEA {0} ({1}) | Preisverlauf",
  ],
  productDescription: [
    "宜家 {0}（{1}），查看{2}的当地标价、人民币参考价与价格记录。",
    "Check the price of IKEA {0} ({1}) in these markets — {2}. See local listings, USD values and price history.",
    "イケア {0}（{1}）の現地価格・円換算額・価格推移を確認。対象地域は{2}。",
    "Preise für IKEA {0} ({1}) in diesen Märkten vergleichen — {2}. Mit Landeswährung, Europreis und Preisverlauf.",
  ],
  note: [
    "点击报价前往当地宜家官网。仅收录各站低价专区内的同货号商品，未计配送费用及额外税费，请核对包装与规格。",
    "Select a price to visit the local IKEA site. Only matching item numbers in low-price collections are included. Check pack sizes and specifications. Shipping and extra taxes are excluded.",
    "価格を選ぶと各国のイケア公式サイトが開きます。低価格商品コーナーで商品番号が一致するものを掲載しています。送料・追加の税金は含みません。数量や仕様もご確認ください。",
    "Ein Klick auf den Preis öffnet die jeweilige IKEA-Seite. Verglichen werden identische Artikelnummern aus den Tiefpreis-Sortimenten. Bitte Packungsgröße und Maße prüfen. Versand und zusätzliche Steuern sind nicht enthalten.",
  ],
  history: ["价格记录", "Price history", "価格推移", "Preisverlauf"],
  historyMarket: [
    "价格记录市场",
    "Market for price history",
    "価格推移の対象国",
    "Land für den Preisverlauf",
  ],
  once: [
    "只有一次采集记录，暂无价格趋势。",
    "One price recorded so far. A trend needs more observations.",
    "記録が1件のため、価格の変化はまだ表示できません。",
    "Bisher liegt nur ein Preis vor. Ein Verlauf ist noch nicht erkennbar.",
  ],
  related: [
    "更多{0}好物",
    "More in {0}",
    "{0}のほかの商品",
    "Mehr aus der Kategorie {0}",
  ],
  directoryTitle: [
    "宜家{0}低价商品目录",
    "IKEA {0} | Budget picks",
    "イケアの{0}｜低価格商品一覧",
    "IKEA – {0} zum kleinen Preis",
  ],
  directoryDescription: [
    "浏览 {0} 款宜家{1}商品，包括{2}等。每款按收录市场中的最低标价折算人民币，点击货号核对当地价格和包装。",
    "Explore {0} IKEA products in {1}, including {2}. Prices show the lowest listing in USD. Open an item to check local prices and pack sizes.",
    "イケアの{1}から{2}など{0}点を掲載。各国の最安掲載価格を円に換算しています。商品ごとに現地価格と内容量を確認できます。",
    "Entdecke {0} IKEA-Produkte in der Kategorie {1}, darunter {2}. Angegeben ist der günstigste erfasste Preis in Euro. Details zu Preis und Packungsgröße findest du beim Artikel.",
  ],
  gallery: [
    "查看商品图片",
    "View gallery",
    "写真で見る",
    "Produktfotos ansehen",
  ],
  pack: ["{0} 件装", "Pack of {0}", "{0}個入り", "{0} Stück"],
  single: ["件", "piece", "点", "Stück"],
  bundle: ["包", "pack", "パック", "Packung"],
};
export function useLocale() {
  const { locale: current } = useRouter();
  const locale = (current || "zh-CN") as Language;
  const column = columns[locale];
  const t = (key: keyof typeof messages, ...args: (number | string)[]) =>
    messages[key][column].replace(/\{(\d+)\}/g, (_, i) =>
      String(args[Number(i)])
    );
  const label = (name: string) =>
    column === 0 ? name : labels[name]?.[column - 1] || name;
  function productLabel(product: Product) {
    if (locale === "en" && product.type) return product.type;
    if (locale === "de-DE" && product.deType) return product.deType;
    return label(product.label);
  }
  const unit = (value: string) => {
    const pack = value.match(/^(\d+) 件装$/);
    return pack
      ? t("pack", pack[1])
      : value === "件"
      ? t("single")
      : value === "pack"
      ? t("bundle")
      : value;
  };
  const join = (items: string[]) =>
    items.join(column === 0 || column === 2 ? "、" : ", ");
  const format = (price: number, symbol: string, currency: string) => {
    const n = price.toLocaleString(locale === "de-DE" ? "de-DE" : "en-US", {
      minimumFractionDigits: currency === "JPY" ? 0 : 2,
      maximumFractionDigits: currency === "JPY" ? 0 : 2,
    });
    return locale === "de-DE" ? n + " " + symbol : symbol + n;
  };
  const money = (o: Offer) =>
    format(o.price, markets[o.key].symbol, markets[o.key].currency);
  const reference = (o: Offer, meta: Meta, always = false) => {
    const from = markets[o.key].currency;
    const to = locales[locale].currency;
    if (from === to) return always ? money(o) : "";
    const value = (o.price * meta.rates[to]) / meta.rates[from];
    const symbol = (
      { CNY: "¥", USD: "US$", EUR: "€", JPY: "¥" } as Record<string, string>
    )[to];
    return (
      (locale === "zh-CN" ? "约 " : locale === "ja" ? "約 " : "≈ ") +
      format(value, symbol, to)
    );
  };
  return {
    locale,
    t,
    label,
    productLabel,
    unit,
    join,
    money,
    reference,
    url: (path: string) => pageUrl(locale, path),
  };
}
