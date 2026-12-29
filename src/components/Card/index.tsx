import Link from "next/link";
import PriceTag from "@/components/PriceTag";
import { useEffect, useState } from "react";
import { useSearchAnalytics } from "@/components/world/useSearchAnalytics";
import { event } from "@/utils/ga";
import type { PageData } from "@/utils/catalog";

type Item = PageData["products"][number];
const money = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
const normalize = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\s.，,-]/g, "")
    .toLowerCase();

function Card({ product: p }: { product: Item }) {
  const [error, setError] = useState(false);
  const last = p.changes[p.changes.length - 1];
  const body = (
    <>
      <div className="cn-picture">
        {!error ? (
          // These are already sized by IKEA. Workers has no Next image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            loading="lazy"
            width={140}
            height={140}
            src={p.image}
            alt={p.name}
            onError={() => setError(true)}
          />
        ) : (
          <span>暂无图片</span>
        )}
      </div>
      <div className="cn-details">
        <div>
          <h3>{p.name}</h3>
          <p>{p.description}</p>
          <small>货号 {p.id}</small>
        </div>
        <div>
          {!p.verified && <small>历史价 · {p.date}</small>}
          {p.member && <strong className="cn-member">宜家会员价</strong>}
          {!p.verified && last?.[2] === "PMP" && <small>活动价</small>}
          {p.verified ? (
            <PriceTag value={"¥" + money.format(p.price)} />
          ) : (
            <strong>¥{money.format(p.price)}</strong>
          )}
          {p.unit && <small className="cn-unit"> / {p.unit}</small>}
          {p.expires && <small>优惠至 {p.expires}</small>}
        </div>
      </div>
    </>
  );
  const other = p.alternative;
  return (
    <article className="cn-entry">
      {p.verified ? (
        <a
          className="cn-item"
          href={"https://www.ikea.cn/cn/zh/p/" + p.id + "/"}
          onClick={() =>
            event("ikea_offer_click", {
              market: "cn",
              item_id: p.id,
              currency: "CNY",
              value: p.price,
              price: p.price,
              placement: "guide",
              items: [{ item_id: p.id, item_name: p.name, price: p.price }],
            })
          }
        >
          {body}
        </a>
      ) : (
        <div className="cn-item">{body}</div>
      )}
      {other && (
        <a
          className="cn-alternative"
          href={"https://www.ikea.cn/cn/zh/p/" + other.id + "/"}
          onClick={() =>
            event("ikea_offer_click", {
              market: "cn",
              item_id: other.id,
              currency: "CNY",
              value: other.price,
              price: other.price,
              placement: "guide_alternative",
              items: [{ item_id: other.id, price: other.price }],
            })
          }
        >
          <strong>同系列在售款 · {other.id} ↗</strong>
          <span>{other.description}</span>
          <small>{other.note}</small>
          <span>
            {other.member && "会员价 "}
            <PriceTag value={"¥" + money.format(other.price)} />
            {other.unit && " / " + other.unit}
          </span>
        </a>
      )}
      {!!p.changes.length && (
        <details className="cn-changes">
          <summary>价格记录 · {p.id}</summary>
          {p.verified && (
            <Link
              href={"/product/" + p.id + "?market=cn#price-history"}
              prefetch={false}
            >
              <a className="block mt-2 text-ikea-blue hover:underline">
                查看近期价格走势 →
              </a>
            </Link>
          )}
          <p>仅列首次、价格或优惠变动及末次记录。未采集的日期不补价。</p>
          {p.changes
            .slice()
            .reverse()
            .map(([day, price, kind, unit]) => (
              <div key={day}>
                <time>{day}</time>
                <span>
                  {kind === "FAM" ? "会员价 " : kind === "PMP" ? "活动价 " : ""}
                  ¥{money.format(price)}
                  {unit && " / " + unit}
                </span>
              </div>
            ))}
        </details>
      )}
    </article>
  );
}

type Props = Pick<PageData, "products" | "date" | "source"> & { query: string };
export default function CardList({ products, date, source, query }: Props) {
  const [originals, setOriginals] = useState(false);
  const [limit, setLimit] = useState(24);
  useEffect(() => setLimit(24), [query]);
  const term = normalize(query);
  const matches = products.filter((p) =>
    normalize(p.name + p.description + p.id).includes(term)
  );
  const old = matches.filter((p) => p.original);
  const list = originals ? old : matches;
  useSearchAnalytics(query, list.length, "china_guide", "cn");
  const current = list.filter((p) => p.verified);
  const history = list.filter((p) => !p.verified);
  return (
    <section aria-label="中国站商品">
      <div className="cn-filters">
        <div className="cn-tabs">
          <button
            aria-pressed={!originals}
            onClick={() => {
              setOriginals(false);
              setLimit(24);
            }}
          >
            全部好物 {matches.length}
          </button>
          <button
            aria-pressed={originals}
            onClick={() => {
              setOriginals(true);
              setLimit(24);
            }}
          >
            旧站商品 {old.length}
          </button>
        </div>
        <p aria-live="polite">
          官网报价 {current.length} 件 · {date} 核对
          {history.length > 0 && (
            <>
              {" "}
              · <a href="#history">历史价 {history.length} 件</a>
            </>
          )}
        </p>
      </div>
      {list.length === 0 && (
        <p className="py-8">没有匹配的商品，试试其他名称或货号。</p>
      )}
      <div className="cn-grid">
        {current.slice(0, limit).map((p) => (
          <Card product={p} key={p.id} />
        ))}
      </div>
      {current.length > limit && (
        <button className="cn-more" onClick={() => setLimit(limit + 24)}>
          查看更多商品（{limit} / {current.length}）
        </button>
      )}
      {history.length > 0 && (
        <section id="history">
          <h2>历史价格 · {history.length} 件</h2>
          <p>
            原货号暂无可核实的现价。下方保留历史报价，同系列在售款按独立货号标注，规格可能不同。
          </p>
          <div className="cn-grid">
            {history.map((p) => (
              <Card product={p} key={p.id} />
            ))}
          </div>
        </section>
      )}
      <p className="cn-note">
        价格以人民币计，实际售价和库存以宜家中国官网为准。
        <a href={source}>查看官网低价优选 ↗</a>
      </p>
    </section>
  );
}
