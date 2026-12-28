import PriceTag from "@/components/PriceTag";
import Link from "next/link";
import {
  Department,
  departments,
  departmentKeys,
  departmentKey,
  departmentPath,
  formatId,
} from "@/world";
import { getDepartment } from "@/utils/worldData";
import { Footer, Header, Seo } from "@/components/world/Shell";
import { Icon } from "@/components/world/Icon";

import { languages, useLocale } from "@/i18n";
export function getStaticPaths() {
  return {
    paths: languages.flatMap((locale) =>
      departmentKeys.map((department) => ({ locale, params: { department } }))
    ),
    fallback: false,
  };
}
export function getStaticProps({
  params,
}: {
  params: { department: Department };
}) {
  return { props: getDepartment(departments[params.department]) };
}

export default function Directory({
  name,
  meta,
  total,
  groups,
}: ReturnType<typeof getDepartment>) {
  const {
    t,
    label: translate,
    join,
    url,
    locale,
    money,
    terms,
    reference,
  } = useLocale();
  const title = t("directoryTitle", translate(name));
  const path = departmentPath(name);
  const description = t(
    "directoryDescription",
    total,
    translate(name),
    join(groups.slice(0, 3).map((g) => translate(g.label)))
  );
  return (
    <div className="world">
      <Seo
        path={path}
        title={title + " | " + t("brand")}
        description={description}
        schema={{
          "@type": "CollectionPage",
          url: url(path),
          inLanguage: locale,
          name: title,
          description,
        }}
      />
      <Header />
      <main className="world-wrap directory">
        <section className="world-intro">
          <h1>{title}</h1>
          <p>{description}</p>
          <Link
            href={{ pathname: "/", query: { category: departmentKey(name) } }}
          >
            <a className="browse-gallery">
              <Icon name="all" size={17} />
              {t("gallery")}
            </a>
          </Link>
        </section>
        <nav aria-label={t("directory")}>
          {groups.map(({ label, items }, i) => (
            <a key={label} href={"#group-" + i}>
              {translate(label)} · {items.length}
            </a>
          ))}
        </nav>
        {groups.map(({ label, items }, i) => (
          <section id={"group-" + i} key={label}>
            <h2>{translate(label)}</h2>
            <ul>
              {items.map((p) => (
                <li key={p.id}>
                  <Link href={"/product/" + p.id} prefetch={false}>
                    <a>
                      <span>
                        <b>{p.name}</b>
                        <small>{formatId(p.id)}</small>
                      </span>
                      <span className="text-right">
                        {terms(p.offer) && <small>{terms(p.offer)}</small>}
                        <PriceTag value={money(p.offer)} />
                        <small>{reference(p.offer, meta)}</small>
                      </span>
                    </a>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
      <Footer meta={meta} />
    </div>
  );
}
