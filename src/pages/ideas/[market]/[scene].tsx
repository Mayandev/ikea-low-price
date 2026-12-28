import ideas from "../../../../data/ideas.json";
import { useContext } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { languages, useLocale } from "@/i18n";
import { ideaPath, scenes, Scene } from "@/ideas";
import { getIdea } from "@/utils/worldData";
import { Market, marketKeys, marketDate, Meta, Product } from "@/world";
import { quote } from "@/shopping";
import { event as track } from "@/utils/ga";
import PriceTag from "@/components/PriceTag";
import { Favorites, Footer, Header, Seo, Tile } from "@/components/world/Shell";
import MarketPicker from "@/components/world/MarketPicker";
import { Icon } from "@/components/world/Icon";
import { useMarket } from "@/components/world/useMarket";

type Params = { market: Market; scene: Scene };
export function getStaticPaths() {
  return {
    paths: languages.flatMap((locale) =>
      marketKeys.flatMap((market) =>
        scenes.map((scene) => ({ locale, params: { market, scene } }))
      )
    ),
    fallback: false,
  };
}
export function getStaticProps({ params }: { params: Params }) {
  const { market, scene } = params;
  return {
    props: { market, scene, ...getIdea(ideas[scene][market].ids, market) },
  };
}

const tips = { rental: "rentalTip", desk: "deskTip", bath: "bathTip" } as const;
const icons = { rental: "furniture", desk: "storage", bath: "bath" } as const;

export default function Idea({
  market,
  scene,
  products,
  meta,
}: Params & { products: Product[]; meta: Meta }) {
  const router = useRouter();
  useMarket(market);
  const { locale, t, amount, money, url } = useLocale();
  const { ids, add } = useContext(Favorites);
  const plan = ideas[scene][market];
  const path = ideaPath(market, scene);
  const { total } = quote(products, market);
  const missing = plan.ids.length - products.length;
  const cap = amount(market, plan.budget);
  const price = money({ key: market, price: total });
  const topic =
    locale === "zh-CN" && scene === "rental" ? "改造出租屋" : t(scene);
  const name =
    missing || total > plan.budget ? t(scene) : t("ideaTitle", cap, topic);
  const title = t("ideaSeo", name, t(market));
  const description = t(
    "ideaDescription",
    t(market),
    name,
    products.length,
    price
  );
  const saved = products.every((p) => ids.includes(p.id));
  const schema = {
    "@type": "CollectionPage",
    name: title,
    description,
    url: url(path),
    inLanguage: router.locale,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: products.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: p.name,
        url: url("/product/" + p.id),
      })),
    },
  };
  return (
    <div className="world">
      <Seo
        title={title}
        description={description}
        schema={schema}
        path={path}
      />
      <Header market={market} />
      <main className="world-wrap idea-page">
        <div className="idea-toolbar">
          <nav aria-label={t("ideas")}>
            {scenes.map((s) => (
              <Link href={ideaPath(market, s)} key={s}>
                <a aria-current={s === scene ? "page" : undefined}>
                  <Icon name={icons[s]} size={19} />
                  {t(s)}
                </a>
              </Link>
            ))}
          </nav>
          <MarketPicker
            market={market}
            onChange={(key) => router.push(ideaPath(key, scene))}
          />
        </div>
        <section className={"idea-hero idea-" + scene}>
          <div className="idea-copy">
            <strong className="eyebrow">IKEA Low Price · {t("ideas")}</strong>
            <h1>{name}</h1>
            <p>{t(tips[scene])}</p>
          </div>
          <div className="idea-art" aria-hidden="true" />
        </section>
        {missing > 0 && <p className="idea-warning">{t("partial", missing)}</p>}
        {total > plan.budget && (
          <p className="idea-warning">{t("overBudget", cap)}</p>
        )}
        <section className="set-bar">
          <div>
            <h2>{t("setPrice", products.length)}</h2>
            <small>{t("checked", marketDate(market, meta))}</small>
          </div>
          <PriceTag value={price} />
          {saved ? (
            <Link href={"/saved?market=" + market}>
              <a className="set-action">
                <Icon name="check" size={17} />
                {t("inList")}
                <Icon name="right" size={16} />
              </a>
            </Link>
          ) : (
            <button
              type="button"
              className="set-action"
              onClick={() => {
                add(products.map((p) => p.id));
                track("save_idea", { market, scene });
              }}
            >
              <Icon name="heart" size={18} />
              {t("saveSet")}
            </button>
          )}
        </section>
        <div className="product-grid">
          {products.map((p) => (
            <Tile
              key={p.id}
              product={p}
              meta={meta}
              section={market}
              priority
            />
          ))}
        </div>
        <p className="idea-note">{t("estimate")}</p>
      </main>
      <Footer meta={meta} market={market} />
    </div>
  );
}
