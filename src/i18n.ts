import { furnitureMessages } from "./furnitureMessages";
import { productArMessages } from "./productArMessages";
import { arMessages } from "./arMessages";
import { arMeasureMessages } from "./arMeasureMessages";
import { fitMessages } from "./fitMessages";
import { nearBudgetMessages } from "./nearBudgetMessages";
import { seriesMessages } from "./seriesMessages";
import { rankingMessages } from "./rankingMessages";
import { plannerMessages } from "./plannerMessages";
import { historyMessages } from "./historyMessages";
import { watchMessages } from "./watchMessages";
import { createContext, useContext } from "react";
import type { Budget } from "@/budget";
import { markets, Market, departments, Offer, Meta, Product } from "@/world";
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
  share: ["分享", "Share", "共有", "Teilen"],
  shareSet: ["分享搭配", "Share set", "コーデを共有", "Set teilen"],
  shareHint: [
    "扫一扫，用手机打开",
    "Scan to open on your phone",
    "スマホで読み取って開く",
    "Zum Öffnen auf dem Handy scannen",
  ],
  sharePrivacy: [
    "只分享商品、地区和房间类型。照片、尺寸和预算留在本机。",
    "Only the items, market and room type are shared. Photos, room size and budget stay on this device.",
    "共有するのは商品、地域、部屋の種類だけです。写真・部屋の寸法・予算は端末に残ります。",
    "Nur Artikel, Land und Raumtyp werden geteilt. Foto, Raummaße und Budget bleiben auf diesem Gerät.",
  ],
  shareLink: ["分享链接", "Share link", "共有リンク", "Link zum Teilen"],
  shareCopy: ["复制链接", "Copy link", "リンクをコピー", "Link kopieren"],
  shareManual: [
    "请选择并复制上方链接。",
    "Select and copy the link above.",
    "上のリンクを選択してコピーしてください。",
    "Markiere und kopiere den Link oben.",
  ],
  saveCard: ["保存搭配图", "Save image", "画像を保存", "Bild speichern"],
  sendCard: ["系统分享", "System share", "端末で共有", "Über Gerät teilen"],
  shareMore: [
    "更多平台",
    "More platforms",
    "ほかのサービス",
    "Weitere Plattformen",
  ],
  shareLess: ["收起", "Show less", "閉じる", "Weniger anzeigen"],
  shareSaveImage: ["保存图片", "Save image", "画像を保存", "Bild speichern"],
  shareOpenImage: ["打开图片", "Open image", "画像を開く", "Bild öffnen"],
  shareImageHint: [
    "先保存图片，再打开{0}发布。链接可在下方复制。",
    "Save the image and post it in {0}. You can copy the link below.",
    "画像を保存し、{0}で投稿してください。リンクは下からコピーできます。",
    "Speichere das Bild und poste es auf {0}. Den Link kannst du unten kopieren.",
  ],
  shareNoImage: [
    "图片暂时不可用。你可以复制下方链接，粘贴到{0}。",
    "Image unavailable. Copy the link below and paste it into {0}.",
    "画像を取得できません。下のリンクをコピーして{0}に貼り付けてください。",
    "Bild nicht verfügbar. Kopiere den Link unten und füge ihn in {0} ein.",
  ],
  xiaohongshu: ["小红书", "RedNote", "小紅書", "RedNote"],
  wechat: ["微信扫码", "WeChat QR", "WeChat QR", "WeChat QR"],
  weibo: ["微博", "Weibo", "Weibo", "Weibo"],
  scanWechat: [
    "用微信扫一扫，打开后点右上角「…」分享给朋友或朋友圈。",
    "Scan in WeChat, then tap ⋯ to share with friends or post to Moments.",
    "WeChatで読み取り、右上の「…」から友達やモーメンツに共有できます。",
    "Scanne den Code mit WeChat. Über „…“ kannst du den Link mit Freunden oder in Moments teilen.",
  ],
  shareCurrent: [
    "扫码查看清单和最新价格",
    "Scan for the list and current prices",
    "最新価格とリストはこちら",
    "Liste und aktuelle Preise abrufen",
  ],
  ...arMessages,
  ...furnitureMessages,
  ...productArMessages,
  roomStudio: [
    "3D 房间搭配",
    "3D room planner",
    "3Dルームプランナー",
    "3D-Raumplaner",
  ],
  roomTilt: [
    "倾斜手机查看搭配",
    "Tilt your device to move the furniture",
    "端末を傾けて家具を動かす",
    "Möbel durch Neigen des Geräts bewegen",
  ],
  roomTiltFailed: [
    "无法读取设备方向，请检查浏览器的运动传感器权限。",
    "Tilt unavailable. Check motion sensor access in your browser.",
    "傾きを取得できません。ブラウザのモーションセンサーの許可を確認してください。",
    "Neigung nicht verfügbar. Prüfe die Berechtigung für Bewegungssensoren im Browser.",
  ],
  arFinder: [
    "AR 家具试摆",
    "AR furniture preview",
    "家具をARで試す",
    "Möbel in AR ansehen",
  ],
  ...arMeasureMessages,
  ...fitMessages,
  ...nearBudgetMessages,
  ...seriesMessages,
  ...plannerMessages,
  ...rankingMessages,
  ...historyMessages,
  ...watchMessages,
  analyticsPaused: [
    "本浏览器已暂停访问统计",
    "Analytics paused in this browser",
    "このブラウザのアクセス解析を停止中",
    "Besuchsstatistik in diesem Browser pausiert",
  ],
  resumeAnalytics: [
    "恢复统计",
    "Resume analytics",
    "解析を再開",
    "Statistik fortsetzen",
  ],
  ikeaLink: [
    "去宜家官网",
    "View at IKEA",
    "イケア公式サイトへ",
    "Bei IKEA ansehen",
  ],
  outsideMarket: [
    "暂无{0}的报价，当前显示{1}的价格。",
    "No price recorded for {0}. Showing {1}.",
    "{0}の価格は未記録のため、{1}の価格を表示しています。",
    "Für {0} liegt kein Preis vor. Angezeigt wird der Preis für {1}.",
  ],
  otherOffers: [
    "其他地区报价",
    "Other markets",
    "ほかの地域の価格",
    "Preise in anderen Ländern",
  ],
  brand: [
    "宜家低价好物",
    "IKEA Price Finder",
    "イケア価格ナビ",
    "IKEA Preisfinder",
  ],
  ideas: ["场景专题", "Room ideas", "暮らしのヒント", "Wohnideen"],
  rental: ["出租屋改造", "Rental refresh", "賃貸の模様替え", "Mietwohnung"],
  desk: ["桌面收纳", "Desk organization", "デスク収納", "Schreibtisch"],
  bath: ["浴室整理", "Bathroom storage", "浴室の整理", "Badezimmer"],
  rentalTip: [
    "书和眼镜搁在床头小桌上，换季衣服装袋收进床底。",
    "Keep your glasses and a book on a bedside table. Slide a bag of off-season clothes under the bed.",
    "ベッド脇のテーブルには眼鏡と読みかけの本を。季節外の服は収納袋に入れてベッドの下へ。",
    "Buch und Brille liegen auf dem Nachttisch. Verstau die Kleidung für die nächste Saison in einer Tasche unterm Bett.",
  ],
  deskTip: [
    "零散的纸收进文件盒，桌上就能摊开一本书。",
    "Tuck loose papers into a magazine file at the edge of your desk to make room for an open book.",
    "散らばった書類を机の端のファイルボックスに立てると、本を広げるスペースができます。",
    "Sortiere lose Blätter in einen Stehsammler am Schreibtischrand. So bleibt Platz für ein aufgeschlagenes Buch.",
  ],
  bathTip: [
    "干净的浴巾叠在架子上，脏衣服随手丢进洗衣袋。",
    "Keep clean towels within reach of the shower and a laundry bag right where you change.",
    "バスタオルは手の届く棚に。脱いだ服はすぐ横のランドリーバッグへ。",
    "Leg frische Handtücher in Griffhöhe ins Regal. Stell den Wäschesack dorthin, wo du dich umziehst.",
  ],
  ideaTitle: [
    "{0}{1}",
    "{1} on a {0} budget",
    "予算{0}で{1}",
    "{1} für bis zu {0}",
  ],
  ideaSeo: [
    "宜家 {0}｜{1} · IKEA Low Price",
    "IKEA {0} | {1} · IKEA Low Price",
    "イケアの{0}｜{1}",
    "IKEA {0} | {1}",
  ],
  ideaDescription: [
    "宜家{0} · {1}。按当地标价各买一份，{2} 款合计 {3}。查看搭配和货号，一键加入收藏清单。",
    "IKEA {0} · {1}. One of each of these {2} picks costs {3} in total. Browse local prices and save the set.",
    "イケア（{0}）の{1}。{2}種類を1点ずつ、合計{3}。現地の価格を確認してまとめて保存できます。",
    "IKEA {0} · {1}. Je ein Stück der {2} Artikel kostet zusammen {3}. Schau dir die Preise an und merke dir das Set.",
  ],
  saveSet: ["收藏整套", "Save the set", "まとめて保存", "Set merken"],
  inList: ["查看收藏清单", "View list", "リストを見る", "Zur Merkliste"],
  partial: [
    "{0} 款暂无当地报价，已从搭配中移除。",
    "{0} picks without local prices are omitted.",
    "現地価格がない{0}点は除外しています。",
    "{0} Artikel ohne lokalen Preis sind ausgenommen.",
  ],
  overBudget: [
    "当前合计超过原预算 {0}。",
    "Total now exceeds the original budget of {0}.",
    "当初の予算{0}を超えています。",
    "Die Summe übersteigt das ursprüngliche Budget von {0}.",
  ],
  setPrice: [
    "{0} 款各一份",
    "{0} picks, one of each",
    "{0}種類を1点ずつ",
    "Je 1 von {0} Artikeln",
  ],
  recent: ["近期新增", "Recently added", "新着", "Neu erfasst"],
  recentTitle: [
    "近 30 天新增收录",
    "Added in the last 30 days",
    "過去30日の新着",
    "In den letzten 30 Tagen erfasst",
  ],
  recentRule: [
    "按本站首次收录当地报价的日期排列，日期不代表宜家上市时间。",
    "Sorted by the date we first recorded a local price. IKEA release dates may differ.",
    "この地域で当サイトが初めて価格を記録した日付順です。イケアの発売日とは異なります。",
    "Sortiert nach der ersten lokalen Preiserfassung bei uns. Das IKEA-Erscheinungsdatum kann abweichen.",
  ],
  addedOn: ["{0} 收录", "Added {0}", "{0} 掲載", "Erfasst am {0}"],
  noRecent: [
    "近 30 天暂无新增收录",
    "No additions in the last 30 days",
    "過去30日の新着はありません",
    "Keine neuen Einträge in den letzten 30 Tagen",
  ],
  baseline: [
    "该地区刚完成首次采集。下一次更新后，这里会显示新收录的货号。",
    "We have the first snapshot for this market. Future updates will show newly tracked items here.",
    "この地域の初回データを取得しました。次回以降に初めて記録した商品がここに表示されます。",
    "Die erste Preisliste liegt vor. Hier erscheinen künftig neu erfasste Artikel.",
  ],
  total: ["清单合计", "List total", "リスト合計", "Gesamtsumme"],
  units: [
    "{0} 款 · {1} 份",
    "{0} products · {1} units",
    "{0}種類 · 計{1}点",
    "{0} Artikel · {1} Einheiten",
  ],
  estimate: [
    "按本地标价计算，整包算一份，不含运费和额外税费。",
    "Local prices per item or pack, excluding delivery and extra taxes.",
    "現地の単品・パック価格で計算。送料や追加の税金は含みません。",
    "Lokale Preise pro Stück oder Packung, ohne Versand und zusätzliche Steuern.",
  ],
  unavailable: [
    "{0} 款暂无当地报价，未计入合计",
    "{0} excluded without a local price",
    "現地価格がない{0}点は合計対象外",
    "{0} ohne lokalen Preis, nicht eingerechnet",
  ],
  less: ["减少一份", "Decrease quantity", "数量を減らす", "Anzahl reduzieren"],
  plus: ["增加一份", "Increase quantity", "数量を増やす", "Anzahl erhöhen"],
  noPrice: [
    "本地暂无报价",
    "No local price",
    "現地価格なし",
    "Kein lokaler Preis",
  ],
  discover: ["发现好物", "Explore", "商品を探す", "Entdecken"],
  compare: ["跨国比价", "Compare prices", "価格比較", "Preisvergleich"],
  saved: ["我的收藏", "Saved", "お気に入り", "Merkliste"],
  moreNav: ["更多", "More", "その他", "Mehr"],
  clearSearch: ["清空搜索", "Clear search", "検索をクリア", "Suche löschen"],
  nav: ["主导航", "Main menu", "メインメニュー", "Hauptmenü"],
  language: ["切换语言", "Language", "言語", "Sprache"],
  search: ["搜索", "Search", "検索", "Suchen"],
  placeholder: [
    "搜索商品、系列或货号",
    "Product, series or item number",
    "商品名・シリーズ・商品番号",
    "Produkt, Serie oder Artikelnr.",
  ],
  previousCategories: [
    "前面的分类",
    "Previous categories",
    "前のカテゴリー",
    "Vorherige Kategorien",
  ],
  nextCategories: [
    "更多分类",
    "More categories",
    "次のカテゴリー",
    "Weitere Kategorien",
  ],
  directory: ["商品目录", "Categories", "カテゴリー", "Kategorien"],
  snapshot: [
    "宜家商品采价",
    "IKEA prices checked",
    "イケア価格確認日",
    "IKEA-Preisstand",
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
  countries: ["{0} 地比价", "{0} markets", "{0}か国", "{0} Länder"],
  from: ["起", "from", "〜", "ab"],
  cn: ["中国大陆", "Mainland China", "中国本土", "Festlandchina"],
  drops: ["近期降价", "Price drops", "値下げ", "Preissenkungen"],
  dropTitle: [
    "近 30 天降价榜",
    "Price drops in 30 days",
    "直近30日の値下げ",
    "Preissenkungen in 30 Tagen",
  ],
  dropRule: [
    "按降幅排序，与近 30 天内最早的可比报价比较。货号、包装和优惠类型须一致。",
    "Ranked by percentage decrease against the earliest comparable price in the past 30 days. Only continuous records with the same item, pack and offer type count.",
    "過去30日間の最初の比較可能な価格からの値下げ率順。商品番号・入数・価格区分が同じ連続した記録のみを比較します。",
    "Sortiert nach prozentualer Senkung gegenüber dem ersten vergleichbaren Preis der letzten 30 Tage. Nur fortlaufende Daten mit gleicher Artikelnummer, Packung und Preisart zählen.",
  ],
  noDrops: [
    "该地区近 30 天暂无可核实的降价",
    "No verified price drops in this market in the last 30 days",
    "この地域では過去30日間に確認された値下げはありません",
    "Keine bestätigten Preissenkungen in dieser Region in den letzten 30 Tagen",
  ],
  tracking: [
    "每天尝试核价。至少需要连续两天的可比报价才能判断降价。",
    "We check daily. A drop needs comparable prices on at least two consecutive days.",
    "毎日価格を確認します。値下げの判定には、同じ条件で2日以上連続した記録が必要です。",
    "Wir prüfen täglich. Für einen Preisrückgang brauchen wir vergleichbare Preise an mindestens zwei aufeinanderfolgenden Tagen.",
  ],
  tracked: [
    "有价格记录",
    "With price history",
    "価格履歴あり",
    "Mit Preisverlauf",
  ],
  since: ["对比 {0}", "vs {0}", "{0} 比", "ggü. {0}"],
  highRecord: ["记录最高价", "Recorded high", "記録最高値", "Höchstpreis"],
  differentTerms: [
    "与最新报价同类型、同包装的记录只有一次，暂不绘制走势。",
    "Only one observation matches the latest offer type and pack size.",
    "同じ価格区分と入数の記録はまだ1件のみです。",
    "Nur ein Preis mit gleicher Preisart und Packungsgröße liegt vor.",
  ],
  lowRecord: ["记录最低价", "Recorded low", "記録最安値", "Tiefstpreis"],
  observations: ["{0} 次采价", "{0} observations", "記録 {0} 件", "{0} Preise"],
  comparable: [
    "仅比较相同报价类型和包装，缺失时段留空。",
    "Same price type and pack only. Gaps indicate missing data.",
    "同じ価格区分と入数のみ比較。空白は記録なし。",
    "Nur gleiche Preisart und Packung. Lücken zeigen fehlende Daten.",
  ],
  records: [
    "查看采价明细",
    "View all observations",
    "すべての記録",
    "Alle Preise ansehen",
  ],
  newLow: [
    "新低价",
    "New lower price",
    "さらに低価格",
    "Neuer niedriger Preis",
  ],
  member: ["会员价", "Member price", "メンバー価格", "Mitgliederpreis"],
  promo: ["活动价", "Special offer", "期間限定価格", "Aktionspreis"],
  until: ["至 {0}", "Until {0}", "{0} まで", "Bis {0}"],
  localCount: ["{0} 件商品", "{0} products", "{0} 点", "{0} Produkte"],
  jp: ["日本", "Japan", "日本", "Japan"],
  us: ["美国", "USA", "アメリカ", "USA"],
  gb: ["英国", "UK", "イギリス", "UK"],
  de: ["德国", "Germany", "ドイツ", "Deutschland"],
  au: ["澳大利亚", "Australia", "オーストラリア", "Australien"],
  global: ["全球", "Global", "世界", "Weltweit"],
  maxPrice: ["预算上限", "Max price", "予算の上限", "Preis bis"],
  unlimited: ["不限", "Any", "指定なし", "Alle"],
  close: ["关闭", "Close", "閉じる", "Schließen"],
  custom: ["自定义", "Custom", "金額指定", "Eigener Preis"],
  apply: ["确定", "Apply", "適用", "Anwenden"],
  clearBudget: [
    "取消预算限制",
    "Remove price limit",
    "予算の上限を解除",
    "Preisgrenze entfernen",
  ],
  budgetNav: [
    "按预算选",
    "Shop by budget",
    "予算から探す",
    "Nach Budget stöbern",
  ],
  within: ["{0}以内", "Up to {0}", "{0}以下", "Bis {0}"],
  finds: ["好物", "Finds", "おすすめ", "Produkte"],
  budgetName: [
    "宜家 {0}以内{1}",
    "IKEA {1} for {0} or less",
    "{0}以下のイケアの{1}",
    "IKEA {1} bis {0}",
  ],
  budgetTitle: [
    "{0}｜{1} · IKEA Low Price",
    "{0} | {1} · IKEA Low Price",
    "{0}｜{1}のイケア低価格商品",
    "{0} | {1} · IKEA Tiefpreise",
  ],
  budgetDescription: [
    "{0}，共 {2} 款。按宜家{1}站单件或整包标价筛选，查看商品货号、当地价格和价格记录。",
    "{0} at IKEA {1}. Browse {2} items by local item or pack price and check article numbers and price history.",
    "{0}を{2}点掲載。イケア（{1}）の現地価格で商品番号や価格推移を確認。セット商品はセット価格で絞り込みます。",
    "{0} bei IKEA in der Region {1}. Entdecke {2} Artikel mit lokalen Stück- oder Packungspreisen, Artikelnummern und Preisverlauf.",
  ],
  market: ["切换市场", "Choose market", "国を選択", "Land wählen"],
  homeTitle: [
    "IKEA Low Price Products | 宜家低价好物",
    "IKEA Low Price Products | Compare prices in 6 markets",
    "世界のイケア低価格商品｜イケアの価格比較",
    "IKEA-Preise weltweit | Günstige IKEA-Produkte",
  ],
  hero: ["宜家", "IKEA ", "イケア", "IKEA "],
  highlight: ["低价好物", "Low Price", "低価格商品", "Tiefpreise"],
  marketHero: ["{0}宜家", "IKEA {0} ", "イケア（{0}）", "IKEA-Preise · "],
  marketHighlight: ["低价好物", "Low Price", "低価格商品", "{0}"],
  homeDescription: [
    "用 IKEA Low Price Products 按预算发现宜家低价好物，浏览本地性价比榜和热门商品，查看当地售价、价格记录和近期降价。",
    "Find IKEA low prices in your market, compare unit costs, browse popular picks and track price changes.",
    "地域のイケアの低価格商品や人気商品を探して、単価や価格推移を確認できます。",
    "Entdecke günstige und beliebte IKEA-Produkte in deiner Region, vergleiche Grundpreise und verfolge Preisänderungen.",
  ],
  marketDescription: [
    "收录宜家{0}站低价专区的 {1} 款商品，查看当地售价、历史价格与近期降价。",
    "Explore {1} IKEA {0} low-price products. See local prices and recent price drops, check dimensions and preview selected furniture in 3D.",
    "イケア（{0}）の低価格商品{1}点を現地価格でチェック。価格の推移と値下げを確認できます。",
    "Entdecke {1} günstige Produkte bei IKEA {0}, lokale Preise, Preisverläufe und aktuelle Preissenkungen.",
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
    "点击报价前往当地宜家官网。仅比较同货号商品，未计配送费用及额外税费，请核对包装与规格。",
    "Select a price to visit the local IKEA site. Only matching item numbers are included. Check pack sizes and specifications. Shipping and extra taxes are excluded.",
    "価格を選ぶと各国のイケア公式サイトが開きます。商品番号が一致するものを掲載しています。送料・追加の税金は含みません。数量や仕様もご確認ください。",
    "Ein Klick auf den Preis öffnet die jeweilige IKEA-Seite. Verglichen werden identische Artikelnummern. Bitte Packungsgröße und Maße prüfen. Versand und zusätzliche Steuern sind nicht enthalten.",
  ],
  history: ["价格记录", "Price history", "価格推移", "Preisverlauf"],
  historyMarket: [
    "报价和价格记录地区",
    "Market for price and history",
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
    "宜家{0}商品目录与价格",
    "IKEA {0} | Products and prices",
    "イケアの{0}｜商品と価格一覧",
    "IKEA {0} | Produkte und Preise",
  ],
  directoryDescription: [
    "收录 {0} 个宜家{1}商品货号，包括{2}等。按地区查看当地价格，展开系列对比规格和包装。",
    "Explore {0} IKEA article numbers in {1}, including {2}. Select a market and expand a series to compare sizes, packs and local prices.",
    "イケアの{1}から{2}など{0}点を掲載。地域を選んで、シリーズごとのサイズ、内容量、現地価格を比較できます。",
    "Entdecke {0} IKEA-Artikel in der Kategorie {1}, darunter {2}. Wähle ein Land und vergleiche Maße, Packungsgrößen und Preise innerhalb einer Serie.",
  ],
  allMarkets: ["全部地区", "All markets", "すべての地域", "Alle Länder"],
  seriesCount: [
    "{0} 个系列 · {1} 个货号",
    "{0} series · {1} items",
    "{0} シリーズ · {1} 点",
    "{0} Serien · {1} Artikel",
  ],
  articleCount: ["{0} 个货号", "{0} items", "{0} 点", "{0} Artikel"],
  otherNumbers: [
    "仅在其他地区收录的货号（{0}）",
    "Items listed only in other markets ({0})",
    "ほかの地域でのみ掲載中の商品番号（{0}）",
    "Nur in anderen Ländern gelistet ({0})",
  ],
  directoryGlobal: [
    "每个货号显示折算后标价最低的地区。点击货号查看各地报价和包装。",
    "Each item shows the lowest listed price after conversion. Open it to compare local prices and pack sizes.",
    "商品番号ごとに換算後の価格が最も低い地域を表示します。詳細で各地域の価格と内容量を確認できます。",
    "Pro Artikel wird das Land mit dem niedrigsten umgerechneten Preis angezeigt. Öffne den Artikel für alle Preise und Packungsgrößen.",
  ],
  gallery: ["大图浏览", "View gallery", "写真で見る", "Produktfotos ansehen"],
  pack: ["{0} 件装", "Pack of {0}", "{0}個入り", "{0} Stück"],
  single: ["件", "piece", "点", "Stück"],
  bundle: ["包", "pack", "パック", "Packung"],
};
// A list may render hundreds of prices and swatch labels on each filter
// change. Reuse one formatter per locale and precision, never per item.
const formats = new Map<string, Intl.NumberFormat>();
function decimal(locale: string, value: number, min = 0, max = 2) {
  const key = locale + ":" + min + ":" + max;
  let fmt = formats.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, {
      minimumFractionDigits: min,
      maximumFractionDigits: max,
    });
    formats.set(key, fmt);
  }
  return fmt.format(value);
}
function localeTools(locale: Language) {
  const column = columns[locale];
  const t = (key: keyof typeof messages, ...args: (number | string)[]) =>
    messages[key][column].replace(/\{(\d+)\}/g, (_, i) =>
      String(args[Number(i)])
    );
  const label = (name: string) =>
    column === 0 ? name : labels[name]?.[column - 1] || name;
  function productLabel(product: Pick<Product, "type" | "deType" | "label">) {
    if (locale === "en" && product.type) return product.type;
    if (locale === "de-DE" && product.deType) return product.deType;
    return label(product.label);
  }
  const unit = (value: string) => {
    if (locale === "zh-CN") return value;
    const pack = value.match(/^(\d+) (?:件套|[个枚条块只片件]装?)$/);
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
    const n = decimal(
      locale === "de-DE" ? "de-DE" : "en-US",
      price,
      currency === "JPY" || currency === "CNY" ? 0 : 2,
      currency === "JPY" ? 0 : 2
    );
    return locale === "de-DE" ? n + " " + symbol : symbol + n;
  };
  const money = (o: Pick<Offer, "key" | "price">) =>
    format(o.price, markets[o.key].symbol, markets[o.key].currency);
  function amount(key: Market, value: number, compact = false) {
    const n = decimal(locale, value);
    if (locale === "zh-CN" && key === "cn" && !compact) return n + " 元";
    if (locale === "ja" && key === "jp") return n + "円";
    const symbol =
      key === "us"
        ? "$"
        : key === "jp" && compact
        ? "¥"
        : key === "cn" && locale === "ja" && !compact
        ? "元"
        : markets[key].symbol;
    return locale === "de-DE" || symbol === "元"
      ? n + " " + symbol
      : symbol + n;
  }
  function budgetName(b: Budget) {
    const kind =
      b.department === "all" ? t("finds") : label(departments[b.department]);
    return t("budgetName", amount(b.market, b.max), kind);
  }
  const terms = (o: Offer) =>
    o.member ? t("member") : o.expires ? t("promo") : "";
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
    amount,
    budgetName,
    productLabel,
    terms,
    unit,
    join,
    money,
    reference,
    url: (path: string) => pageUrl(locale, path),
  };
}

// A filter or page change also updates Next's router context. Product cards
// only need to reformat their labels when the language itself changes.
const ActiveLocale = createContext("zh-CN");
export const LocaleProvider = ActiveLocale.Provider;
const formatters = new Map<string, ReturnType<typeof localeTools>>(
  languages.map((key) => [key, localeTools(key)] as const)
);
export function useLocale() {
  return formatters.get(useContext(ActiveLocale)) || formatters.get("zh-CN")!;
}
