/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useRouter } from "next/router";
import {
  useMemo,
  useState,
  useRef,
  useEffect,
  useCallback,
  useContext,
} from "react";
import { getStudioCatalog } from "@/utils/worldData";
import { useMarket } from "@/components/world/useMarket";
import MarketPicker from "@/components/world/MarketPicker";
import { Header, Footer, Seo, Favorites } from "@/components/world/Shell";
import { Icon } from "@/components/world/Icon";
import PriceTag from "@/components/PriceTag";
import RoomScan from "@/components/world/RoomScan";
import RoomSize, { RoomInput } from "@/components/world/RoomSize";
import {
  Model,
  Floor,
  Montage,
  Photo,
  readPhoto,
  pieceImage,
} from "@/components/world/StudioView";
import { studioMinimum, studioPlans, StudioPlan, Intent } from "@/studioPlans";
import { Placement, arrange, sampleRoom } from "@/studioRoom";
import { studioText } from "@/studioText";
import { useLocale } from "@/i18n";
import { Market, markets, Product } from "@/world";
import { productHref, Size } from "@/fit";
import css from "@/styles/studio.module.css";

export function getStaticProps() {
  return { props: getStudioCatalog() };
}
const path = "/room-studio";
const defaults = { cn: 1000, us: 300, gb: 250, jp: 35000, au: 400, de: 250 };
const purposes = {
  lounge: "furniture",
  work: "lamp",
  dining: "kitchen",
  storage: "storage",
} as const;
const intents = Object.keys(purposes) as Intent[];
const clear: {
  locked: string[];
  exclude: string[];
  kept?: StudioPlan;
  seed: number;
} = { locked: [], exclude: [], seed: 2 };
function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export default function Studio({
  items,
  meta,
}: ReturnType<typeof getStudioCatalog>) {
  const router = useRouter();
  const market = useMarket();
  const { locale, t, url } = useLocale();
  const text = studioText(locale);
  const [photo, setPhoto] = useState<Photo>();
  const [message, status] = useState<"loading" | "error">();
  const [room, setRoom] = useState(sampleRoom);
  const [scanned, setScanned] = useState(false);
  const [dialog, open] = useState<RoomInput>();
  const closeDialog = useCallback(() => open(undefined), []);
  const picker = useRef<HTMLInputElement>(null);
  const pending = useRef(0);
  useEffect(
    () => () => {
      pending.current++;
    },
    []
  );
  async function choose(file?: File) {
    const n = ++pending.current;
    if (!file) {
      setPhoto(undefined);
      status(undefined);
      return;
    }
    status("loading");
    try {
      const result = await readPhoto(file);
      if (n === pending.current) {
        setPhoto(result);
        status(undefined);
      }
    } catch {
      if (n === pending.current) status("error");
    }
  }
  return (
    <div className="world">
      <Seo
        title={text("title")}
        description={text("description")}
        path={path}
        image="/ar-room.webp"
        schema={{
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: t("roomStudio"),
          url: url(path),
          description: text("description"),
          inLanguage: locale,
          applicationCategory: "DesignApplication",
          operatingSystem: "Web",
        }}
      />
      <Header
        market={market}
        marketPicker={
          <MarketPicker
            market={market}
            onChange={(key) =>
              router.replace(
                { pathname: path, query: { market: key } },
                undefined,
                { shallow: true, scroll: false }
              )
            }
          />
        }
      />
      <main className={"world-wrap " + css.page}>
        <section className={css.head}>
          <div>
            <h1>{t("roomStudio")}</h1>
            <p>{text("lead")}</p>
          </div>
          <div className={css.actions}>
            <input
              type="file"
              hidden
              accept="image/*"
              ref={picker}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) choose(f);
              }}
            />
            <button
              className={css.pill}
              onClick={() => picker.current?.click()}
            >
              <Icon name="camera" size={18} />
              {text(photo ? "replace" : "photo")}
            </button>
            <RoomScan
              onScan={(size) =>
                open({ size: { ...size, h: 0 }, source: "scan" })
              }
              onUnsupported={() => open({ size: room, source: "unsupported" })}
            />
          </div>
        </section>
        {message && (
          <p role="status">
            {message === "error" ? text(message) : t(message)}
          </p>
        )}
        <Workspace
          key={market}
          market={market}
          products={items}
          room={room}
          scanned={scanned}
          photo={photo}
          edit={() => open({ size: room })}
          remove={() => choose()}
        />
        <div className={css.notes}>
          <p>{text("privacy")}</p>
          <p>{text("notice")}</p>
        </div>
        {dialog && (
          <RoomSize
            input={dialog}
            apply={(size, scan) => {
              setRoom(size);
              setScanned(scan);
              open(undefined);
            }}
            close={closeDialog}
          />
        )}
      </main>
      <Footer market={market} meta={meta} />
    </div>
  );
}

type View = "3d" | "floor" | "photoTab";
function Workspace({
  market,
  products,
  room,
  scanned,
  photo,
  edit,
  remove,
}: {
  market: Market;
  products: Product[];
  room: Size;
  scanned: boolean;
  photo?: Photo;
  edit: () => void;
  remove: () => void;
}) {
  const { t, locale, amount, productLabel } = useLocale();
  const text = studioText(locale);
  const { ids, add } = useContext(Favorites);
  const [intent, setIntent] = useState<Intent>("lounge");
  const [limit, budgetInput] = useState(String(defaults[market]));
  const [batch, setBatch] = useState(clear);
  const [index, select] = useState(0);
  const [done, exhausted] = useState(false);
  const [mode, view] = useState<View>(photo ? "photoTab" : "3d");
  const [failed, unavailable] = useState(false);
  const [custom, place] = useState<Placement[]>();
  const [resetId, reset] = useState(0);
  const fail = useCallback(() => {
    unavailable(true);
    view("floor");
  }, []);
  const normalized = limit.trim().replace(",", ".");
  const budget = (market === "jp" ? /^\d{1,9}$/ : /^\d{1,9}(\.\d{0,2})?$/).test(
    normalized
  )
    ? Number(normalized)
    : 0;
  const format = (n: number) => amount(market, n, true);
  const options = useMemo(
    () => ({
      market,
      intent,
      budget,
      locked: batch.locked,
      palette: photo?.palette,
      brightness: photo?.brightness,
      accept: (p: StudioPlan) => !!arrange(room, p),
    }),
    [market, intent, budget, batch.locked, photo, room]
  );
  const plans = useMemo(() => {
    const matches = studioPlans(products, {
      ...options,
      exclude: batch.exclude,
      random: seeded(batch.seed),
    });
    const keep = batch.kept;
    if (!keep || keep.total > options.budget || !options.accept(keep))
      return matches;
    return [keep, ...matches.filter((p) => p.key !== keep.key)].slice(0, 3);
  }, [options, batch, products]);
  const plan = plans[index] || plans[0];
  const min =
    !plan && budget
      ? studioMinimum(products, market, intent, options)
      : undefined;
  const layout = useMemo(
    () => (plan ? arrange(room, plan) || [] : []),
    [room, plan]
  );
  const positions =
    custom && custom[0].piece === layout[0]?.piece ? custom : layout;
  function pick(i = 0) {
    select(i);
    place(undefined);
    exhausted(false);
  }
  function fresh() {
    setBatch(clear);
    pick();
  }
  useEffect(() => {
    setBatch((prev) =>
      prev === clear ? prev : { ...clear, locked: prev.locked }
    );
    select(0);
    place(undefined);
    exhausted(false);
  }, [room, photo]);
  useEffect(() => {
    reset((n) => n + 1);
    view(photo ? "photoTab" : failed ? "floor" : "3d");
  }, [photo, failed]);
  useEffect(() => {
    if (room !== sampleRoom) view(failed ? "floor" : "3d");
  }, [room, failed]);
  function setBudget(next: string) {
    budgetInput(next);
    setBatch({ ...clear, locked: batch.locked });
    pick();
  }
  function shuffle() {
    const shown = plans.map((p) => p.key);
    const seed = 1 + Math.floor(Math.random() * 2147483645);
    for (const exclude of [[...batch.exclude, ...shown], shown]) {
      if (
        studioPlans(products, { ...options, exclude, random: seeded(seed) })
          .length
      ) {
        setBatch({ locked: batch.locked, exclude, seed });
        pick();
        return;
      }
    }
    exhausted(true);
  }
  function pin(id: string) {
    const locked = batch.locked.includes(id)
      ? batch.locked.filter((k) => k !== id)
      : [...batch.locked, id];
    setBatch({ ...clear, locked, kept: plan });
    select(0);
    exhausted(false);
  }
  const saved = plan && plan.items.every((p) => ids.includes(p.product.id));
  const modes: View[] = photo ? ["photoTab", "3d", "floor"] : ["3d", "floor"];
  const current =
    mode === "photoTab" && !photo ? (failed ? "floor" : "3d") : mode;
  return (
    <div className={css.grid}>
      <div className={css.preview}>
        <div className={css.stage} data-mode={current}>
          <div className={css.tools}>
            <div className={css.switcher}>
              {modes.map((m) => (
                <button
                  key={m}
                  aria-pressed={m === current}
                  disabled={m === "3d" && failed}
                  onClick={() => view(m)}
                >
                  {m === "3d" ? "3D" : text(m)}
                </button>
              ))}
            </div>
            <button className={css.sizing} onClick={edit} title={text("room")}>
              <Icon name="ruler" size={16} />
              <span>
                {text(room === sampleRoom ? "demo" : scanned ? "scan" : "room")}
              </span>
              {room.w} × {room.d} × {room.h} cm <Icon name="edit" size={14} />
            </button>
          </div>
          {current === "3d" ? (
            <Model
              key={
                room.w +
                "-" +
                room.d +
                "-" +
                room.h +
                "-" +
                String(room === sampleRoom)
              }
              room={room}
              layout={positions}
              fail={fail}
            />
          ) : current === "floor" ? (
            <Floor
              key={plan?.key}
              room={room}
              layout={positions}
              change={place}
              reset={() => place(undefined)}
            />
          ) : null}
          {photo && (
            <div hidden={current !== "photoTab"}>
              <Montage
                key={plan?.key + "-" + resetId}
                photo={photo}
                layout={layout}
                remove={remove}
              />
            </div>
          )}
        </div>
        {failed && current === "floor" && (
          <small role="status">{text("unavailable")}</small>
        )}
        {photo && (
          <div className={css.palette}>
            <span>
              {text("colors")}
              {photo.palette.map((c, i) => (
                <i key={i} style={{ background: c }} />
              ))}
            </span>
            {current === "photoTab" && <small>{text("drag")}</small>}
          </div>
        )}
        <div className={css.choices}>
          {plans.map((option, i) => (
            <button
              key={option.key}
              aria-pressed={plan === option}
              onClick={() => {
                if (plan !== option) pick(i);
              }}
            >
              <span className={css.mini}>
                {option.items.map((p) => (
                  <img key={p.model} src={pieceImage(p.model)} alt="" />
                ))}
              </span>
              <span>
                {text("option")}
                {String.fromCharCode(65 + i)}
                <strong>{format(option.total)}</strong>
              </span>
            </button>
          ))}
        </div>
      </div>
      <section className={css.panel}>
        <h2>{text("purpose")}</h2>
        <div className={css.intents}>
          {intents.map((key) => (
            <button
              key={key}
              onClick={() => {
                if (key !== intent) {
                  setIntent(key);
                  fresh();
                  reset((n) => n + 1);
                }
              }}
              aria-pressed={key === intent}
            >
              <Icon name={purposes[key]} size={22} />
              {text(key)}
            </button>
          ))}
        </div>
        <div className={css.row}>
          <label htmlFor="studio-budget">{text("budget")}</label>
          <div className={css.money}>
            {markets[market].symbol}
            <input
              id="studio-budget"
              autoComplete="off"
              inputMode={market === "jp" ? "numeric" : "decimal"}
              maxLength={12}
              value={limit}
              onChange={(e) => setBudget(e.target.value)}
            />
          </div>
        </div>
        <button
          className={css.primary}
          disabled={!plan || done}
          onClick={shuffle}
        >
          <Icon name="shuffle" size={18} />
          {text("shuffle")}
        </button>
        {done && <p role="status">{text("exhausted")}</p>}
        {!plan && (
          <p role="status">
            {!budget ? (
              text("invalid")
            ) : min && budget < min ? (
              <>
                {text("minimum")}
                <button
                  className={css.link}
                  onClick={() => setBudget(String(min))}
                >
                  {format(min)}
                </button>
              </>
            ) : (
              text("none")
            )}
          </p>
        )}
        {(done || !plan) && !!batch.locked.length && (
          <button className={css.link} onClick={fresh}>
            {text("unlock")}
          </button>
        )}
        {plan && (
          <>
            <div className={css.row}>
              <h2>
                {text("list")} · {String.fromCharCode(65 + plans.indexOf(plan))}
              </h2>
              <PriceTag value={format(plan.total)} />
            </div>
            <div className={css.meter}>
              <div style={{ width: (100 * plan.total) / budget + "%" }} />
            </div>
            <small aria-live="polite">
              {text("left")}{" "}
              {format(Math.round((budget - plan.total) * 100) / 100)}
            </small>
            <ul>
              {plan.items.map(({ product: p, price, model }) => {
                const pinned = batch.locked.includes(p.id);
                const label = text(pinned ? "unpin" : "pin");
                return (
                  <li key={p.id}>
                    <Link href={productHref(p.id, market)} prefetch={false}>
                      <a target="_blank" rel="noopener noreferrer">
                        <img src={pieceImage(model)} alt="" />
                        <span>
                          <strong>{p.name}</strong>
                          <small>
                            {productLabel(p)} · {p.size!.w} × {p.size!.d} ×{" "}
                            {p.size!.h} cm
                          </small>
                        </span>
                        <b>{format(price)}</b>
                      </a>
                    </Link>
                    <button
                      title={label}
                      aria-label={label + " " + p.name}
                      aria-pressed={pinned}
                      onClick={() => pin(p.id)}
                    >
                      <Icon name="pin" filled={pinned} size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
            {!!batch.locked.length && (
              <button className={css.link} onClick={fresh}>
                {text("kept")} {batch.locked.length} · {text("unlock")}
              </button>
            )}
            {saved ? (
              <Link href={"/saved?market=" + market}>
                <a className={css.save}>
                  <Icon name="check" size={17} />
                  {text("saved")}
                  <Icon name="right" size={16} />
                </a>
              </Link>
            ) : (
              <button
                className={css.save}
                onClick={() => add(plan.items.map((p) => p.product.id))}
              >
                <Icon name="heart" size={18} />
                {text("save")}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
