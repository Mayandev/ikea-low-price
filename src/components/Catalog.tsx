import { socialCard } from "@/social";
import { readLocal } from "@/localFilters";
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import Link from "next/link";
import Banner from "./Banner";
import CardList from "./Card";
import Category from "./Category";
import { Header } from "./world/Shell";
import { CategoryColorMap, CategoryMap, roomPath, siteUrl } from "@/const";
import type { PageData } from "@/utils/catalog";

export default function Catalog({
  room,
  heading,
  description,
  tips,
  products,
  rooms,
  date,
  source,
}: PageData) {
  const [query, setQuery] = useState("");
  const { q } = readLocal(useRouter().query);
  useEffect(() => setQuery(typeof q === "string" ? q : ""), [q]);
  const home = room === "all";
  const title = home
    ? "宜家中国低价好物与人民币价格 | IKEA Low Price China"
    : `宜家${heading}｜IKEA 中国大陆选购指南`;
  const canonical = siteUrl + roomPath(room);
  const image = socialCard(roomPath(room), "zh-CN");
  const schema = home
    ? {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "宜家低价好物",
        inLanguage: "zh-CN",
        url: canonical,
      }
    : {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "宜家低价好物",
            item: siteUrl + "/cn",
          },
          { "@type": "ListItem", position: 2, name: heading, item: canonical },
        ],
      };
  return (
    <>
      <Head>
        <meta name="theme-color" content={CategoryColorMap[room]} />
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={canonical} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="FurniRadar" />
        <meta property="og:locale" content="zh_CN" />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={canonical} />
        <meta property="og:image" content={image} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={image} />
        <meta property="og:image:secure_url" content={image} />
        <meta property="og:image:type" content="image/jpeg" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={title} />
        <meta name="twitter:image:alt" content={title} />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
          }}
        />
      </Head>
      <Header query={query} search={setQuery} />
      <main className="cn-catalog max-w-6xl mx-auto px-4 sm:px-8 pt-4 sm:pt-6 text-gray-900 dark:text-white">
        <Banner room={room} heading={heading} />
        <Category room={room} />
        {!home && (
          <p className="text-base leading-7 font-normal mb-3">{description}</p>
        )}
        <CardList
          key={room}
          products={products}
          date={date}
          source={source}
          query={query}
        />
        <section className="my-8">
          <h2 className="text-xl mb-4">
            {home ? "按空间挑选好物" : CategoryMap[room] + "选购清单"}
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {rooms.map(({ key, title, summary }) => (
              <Link href={roomPath(key)} key={key} prefetch={false}>
                <a className="group bg-white rounded-xl p-5 text-gray-900 hover:shadow-md">
                  <h3 className="flex items-center text-lg group-hover:underline">
                    <span
                      aria-hidden="true"
                      className="mr-2 w-3 h-3 rounded-full"
                      style={{ backgroundColor: CategoryColorMap[key] }}
                    />
                    {title}
                    <span aria-hidden="true" className="ml-auto">
                      →
                    </span>
                  </h3>
                  <p className="font-normal text-sm leading-6 mt-2 text-gray-600">
                    {summary}
                  </p>
                </a>
              </Link>
            ))}
            {tips.map(({ name, url, text }) => (
              <article
                key={url}
                className="p-5 bg-white text-gray-900 rounded-xl flex flex-col"
              >
                <h3 className="text-lg">{name}</h3>
                <p className="mt-2 mb-4 leading-7 font-normal text-gray-700 flex-1">
                  {text}
                </p>
                <a
                  className="text-ikea-blue hover:underline text-sm"
                  href={url}
                >
                  去宜家查看{name} <span aria-hidden="true">↗</span>
                </a>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer className="flex justify-center text-gray-700 py-4 font-bold dark:text-white">
        <a
          href="https://github.com/mayandev/ikea-low-price"
          className="hover:underline mx-3"
        >
          GitHub
        </a>
        {" · "}
        <a
          href="https://www.figma.com/file/h4Hk102P1yG8ledPaEcp7Y/IKEA-Low-Price"
          className="hover:underline mx-3"
        >
          设计稿
        </a>
        {" · "}
        <a
          href="https://dun.mianbaoduo.com/@mayandev "
          className="hover:underline mx-3"
        >
          打赏开发者
        </a>
      </footer>
    </>
  );
}
