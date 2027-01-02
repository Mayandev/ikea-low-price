import { readLocal } from "@/localFilters";
import ideas from "../../../../data/ideas.json";
import IdeaPlanner, { IdeaItems } from "@/components/world/IdeaPlanner";
import Link from "next/link";
import { useRouter } from "next/router";
import { languages, useLocale } from "@/i18n";
import { ideaPath, scenes, Scene } from "@/ideas";
import { getIdea } from "@/utils/worldData";
import { Market, marketKeys } from "@/world";
import { quote } from "@/shopping";
import { Footer, Header, Seo } from "@/components/world/Shell";
import MarketPicker from "@/components/world/MarketPicker";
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
const topics = { rental: "改造出租屋", desk: "整理书桌", bath: "整理浴室" };

export default function Idea(props: IdeaItems) {
  const { market, scene, products, meta } = props;
  const router = useRouter();
  const { budget, picks } = readLocal(router.query);
  useMarket(market);
  const { locale, t, amount, money, url } = useLocale();
  const plan = ideas[scene][market];
  const path = ideaPath(market, scene);
  const { total } = quote(products, market);
  const missing = plan.ids.length - products.length;
  const cap = amount(market, plan.budget);
  const price = money({ key: market, price: total });
  const topic = locale === "zh-CN" ? topics[scene] : t(scene);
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
                <a aria-current={s === scene ? "page" : undefined}>{t(s)}</a>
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
            <h1>{budget || picks ? t(scene) : name}</h1>
            <p>{t(tips[scene])}</p>
          </div>
          <div className="idea-art" data-market={market} aria-hidden="true">
            {products.map(({ id, name, render }) => (
              <span
                key={id}
                data-piece={name}
                style={{
                  backgroundImage:
                    name === "VESKEN" && render
                      ? `url("/studio/pieces/${render}.webp")`
                      : `url("/thumb/featured/${id}.webp")`,
                }}
              />
            ))}
          </div>
        </section>
        {missing > 0 && <p className="idea-warning">{t("partial", missing)}</p>}
        {total > plan.budget && (
          <p className="idea-warning">{t("overBudget", cap)}</p>
        )}
        <IdeaPlanner key={path} {...props} limit={plan.budget} />
        <p className="idea-note">{t("estimate")}</p>
      </main>
      <Footer meta={meta} market={market} />
    </div>
  );
}
