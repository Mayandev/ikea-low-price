/* eslint-disable @next/next/no-img-element */
import { roomLead, roomImage } from "../../cloudflare/previewFields";
import ShareButton from "@/components/world/ShareButton";
import DecorShelf, { DecorState } from "@/components/world/DecorShelf";
import {
  Accent,
  additions,
  roomTotal,
  localDecor,
  readSharedRoom,
  sharePath,
} from "@/studioDecor";
import { cents } from "@/planning";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  useMemo,
  useState,
  useRef,
  useEffect,
  useCallback,
  useContext,
  CSSProperties,
} from "react";
import { useCatalog } from "@/components/world/useCatalog";
import { studioData } from "@/studioData";
import { getStudioCatalog } from "@/utils/worldData";
import { useMarket } from "@/components/world/useMarket";
import MarketPicker from "@/components/world/MarketPicker";
import { Header, Footer, Seo, Favorites } from "@/components/world/Shell";
import { Icon } from "@/components/world/Icon";
import PriceTag, { priceTicket } from "@/components/PriceTag";
import RoomScan from "@/components/world/RoomScan";
import RoomSize, { RoomInput } from "@/components/world/RoomSize";
import {
  Model,
  Floor,
  Montage,
  PhotoEdits,
  Photo,
  readPhoto,
  pieceImage,
} from "@/components/world/StudioView";
import {
  availableIntents,
  studioMinimum,
  studioPlans,
  studioStarter,
  StudioPlan,
  StudioProduct,
  Intent,
} from "@/studioPlans";
import { Placement, arrange, roomConstraints, sampleRoom } from "@/studioRoom";
import { studioText } from "@/studioText";
import { useLocale } from "@/i18n";
import { Market, markets, furniturePath } from "@/world";
import { productHref, Size } from "@/fit";
import { budgetValue } from "@/planning";
import css from "@/styles/studio.module.css";

export function getStaticProps({ locale }: { locale?: string }) {
  return { props: getStudioCatalog(locale) };
}
const path = "/room-studio";
const defaults = { cn: 1000, us: 300, gb: 250, jp: 35000, au: 400, de: 250 };
const purposes = {
  lounge: "furniture",
  bedroom: "bed",
  work: "lamp",
  dining: "kitchen",
  storage: "storage",
} as const;
const intents = Object.keys(purposes) as Intent[];
type Batch = {
  locked: string[];
  exclude: string[];
  kept?: { plan: StudioPlan; index: number };
  seed: number;
};
const clear: Batch = { locked: [], exclude: [], seed: 2 };
function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export default function Studio({
  items: initialItems,
  decor: initialDecor,
  market: initialMarket,
  meta,
  roomLinks,
}: ReturnType<typeof getStudioCatalog>) {
  const router = useRouter();
  const market = useMarket();
  const switching = market !== initialMarket;
  const {
    items: products,
    failed,
    retry,
  } = useCatalog(market, meta.version, switching);
  const waiting = switching && !products;
  const { items, decor } = useMemo(
    () =>
      switching
        ? studioData(products || [], market)
        : { items: initialItems, decor: initialDecor },
    [switching, products, market, initialItems, initialDecor]
  );
  const available = useMemo(
    () => availableIntents(items, market),
    [items, market]
  );
  const requested = intents.find((i) => i === router.query.intent);
  const purpose =
    requested && available.includes(requested)
      ? requested
      : available[0] || "lounge";
  const local = useMemo(() => localDecor(decor, market), [decor, market]);
  const raw = router.query.set;
  const shared = useMemo(() => {
    if (
      !raw ||
      requested !== purpose ||
      router.query.market !== market ||
      router.query.item
    )
      return;
    return readSharedRoom(items, local, market, purpose, raw);
  }, [
    raw,
    requested,
    purpose,
    router.query.market,
    router.query.item,
    market,
    items,
    local,
  ]);
  const item = router.query.item;
  const starter = useMemo(() => {
    if (typeof item !== "string" || !/^s?\d{8}$/.test(item)) return;
    const result = studioStarter(
      items,
      market,
      item,
      roomConstraints(sampleRoom)
    );
    return result?.intent === purpose ? result : undefined;
  }, [items, market, purpose, item]);
  const { locale, t, url } = useLocale();
  const text = studioText(locale);
  const [photo, setPhoto] = useState<Photo>();
  const [message, status] = useState<"loading" | "error">();
  const [ownRoom, setRoom] = useState<Size>();
  const room = ownRoom || shared?.room || sampleRoom;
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
        preview={
          shared
            ? {
                path: sharePath(market, purpose, shared.plan, shared.extras),
                lead: roomLead(
                  locale,
                  market,
                  shared.total,
                  shared.plan.items.map((row) => row.product.name)
                ),
                image: roomImage(locale, purpose),
              }
            : undefined
        }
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
                { pathname: path, query: { market: key, intent: purpose } },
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
              aria-busy={message === "loading"}
            >
              <Icon name="camera" size={18} />
              {message === "loading"
                ? t("loading")
                : text(photo ? "replace" : "photo")}
            </button>
            <RoomScan
              onScan={(size) =>
                open({ size: { ...size, h: 0 }, source: "scan" })
              }
              onUnsupported={() => open({ size: room, source: "unsupported" })}
            />
          </div>
        </section>
        {message === "error" && <p role="status">{text(message)}</p>}
        {waiting ? (
          <div role="status" className={css.frameNote}>
            {failed ? (
              <button type="button" className={css.link} onClick={retry}>
                {t("retry")}
              </button>
            ) : (
              t("loading")
            )}
          </div>
        ) : (
          <>
            {router.isReady && item && !starter && (
              <p role="status" className={css.frameNote}>
                {text("missingStart")}
              </p>
            )}
            {router.isReady && !item && requested && requested !== purpose && (
              <p role="status" className={css.frameNote}>
                {text("missingRoom").replace("{0}", text(requested))}
              </p>
            )}
            {router.isReady && raw && !shared && (
              <p role="status" className={css.frameNote}>
                {text("missingShare")}
              </p>
            )}
            <Workspace
              key={market}
              shared={shared}
              local={local}
              sample={!ownRoom}
              available={available}
              starter={starter}
              releaseStarter={() => {
                if (starter)
                  router.replace(
                    { pathname: path, query: { market, intent: purpose } },
                    undefined,
                    { shallow: true, scroll: false }
                  );
              }}
              intent={purpose}
              setIntent={(intent) =>
                router.replace(
                  { pathname: path, query: { market, intent } },
                  undefined,
                  { shallow: true, scroll: false }
                )
              }
              market={market}
              products={items}
              catalog={furniturePath(
                market,
                roomLinks[market].find(
                  (key) => key === (purpose === "lounge" ? "living" : purpose)
                )
              )}
              room={room}
              scanned={scanned}
              photo={photo}
              edit={() => open({ size: room })}
              remove={() => choose()}
            />
          </>
        )}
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

type Adjustment = {
  layout?: Placement[];
  photo?: PhotoEdits;
  decor?: DecorState;
};
type Adjustments = Record<string, Adjustment>;
type View = "3d" | "floor" | "photoTab";
function Workspace({
  local,
  shared,
  sample,
  available,
  starter,
  releaseStarter,
  intent,
  setIntent,
  catalog,
  market,
  products,
  room,
  scanned,
  photo,
  edit,
  remove,
}: {
  sample: boolean;
  local: Accent[];
  shared: ReturnType<typeof readSharedRoom>;
  available: Intent[];
  market: Market;
  starter: ReturnType<typeof studioStarter>;
  releaseStarter: () => void;
  intent: Intent;
  setIntent: (key: Intent) => void;
  catalog: string;
  products: StudioProduct[];
  room: Size;
  scanned: boolean;
  photo?: Photo;
  edit: () => void;
  remove: () => void;
}) {
  const { t, locale, amount, productLabel } = useLocale();
  const text = studioText(locale);
  const { ids, add } = useContext(Favorites);
  const anchorId = starter?.id;
  const example = starter?.example;
  const [customBudget, setCustomBudget] = useState(false);
  const [limit, budgetInput] = useState(String(defaults[market]));
  const [batch, setBatch] = useState(clear);
  const shuffleButton = useRef<HTMLButtonElement>(null);
  const [previous, remember] = useState<{
    batch: Batch;
    index: number;
    custom: Adjustments;
  }>();
  const [index, select] = useState(0);
  const [done, exhausted] = useState(false);
  const [mode, view] = useState<View>(photo ? "photoTab" : "3d");
  const [failed, unavailable] = useState(false);
  const [custom, place] = useState<Adjustments>({});
  const [resetId, reset] = useState(0);
  const fail = useCallback(() => {
    unavailable(true);
    view("floor");
  }, []);
  const budget = budgetValue(limit, market) || 0;
  const format = (n: number) => amount(market, n, true);
  const options = useMemo(
    () => ({
      market,
      intent,
      budget,
      locked: batch.locked,
      palette: photo?.palette,
      brightness: photo?.brightness,
      accept: roomConstraints(room),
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
    if (!keep || keep.plan.total > options.budget || !options.accept(keep.plan))
      return matches;
    // Pinning should not jump the selected card from B or C back to A.
    const rest = matches.filter((p) => p.key !== keep.plan.key).slice(0, 2);
    rest.splice(keep.index, 0, keep.plan);
    return rest;
  }, [options, batch, products]);
  const plan = plans[Math.min(index, plans.length - 1)];
  const min = useMemo(
    () =>
      !plan && budget
        ? studioMinimum(products, market, intent, options)
        : undefined,
    [plan, budget, products, market, intent, options]
  );
  const layout = useMemo(
    () => (plan ? arrange(room, plan) || [] : []),
    [room, plan]
  );
  // A, B and C are independent workspaces. Keep only this batch and
  // one undo step in memory, including photo positions and scale.
  const edits = plan && custom[plan.key];
  const extras = edits?.decor?.items || {};
  const extraItems = additions(extras);
  const total = plan ? roomTotal(plan, extras) : 0;
  const selectedIds = plan
    ? [
        ...plan.items.map((i) => i.product.id),
        ...extraItems.map((row) => row.id),
      ]
    : [];
  function adjust(next: Adjustment) {
    if (!plan) return;
    place((prev) => ({
      ...prev,
      [plan.key]: { ...prev[plan.key], ...next },
    }));
  }
  function startBatch() {
    select(0);
    place({});
    exhausted(false);
  }
  function fresh() {
    setBatch(clear);
    remember(undefined);
    startBatch();
  }
  useEffect(() => {
    remember(undefined);
    setBatch((prev) =>
      prev === clear ? prev : { ...clear, locked: prev.locked }
    );
    startBatch();
  }, [room, photo]);
  // Product links select an example set, never pass a personal budget in
  // the URL. Editing the budget, room or photo must not reapply this default.
  useEffect(() => {
    if (!anchorId || !example) return;
    budgetInput(String(example));
    setCustomBudget(false);
    setBatch({ ...clear, locked: [anchorId] });
    remember(undefined);
    startBatch();
  }, [anchorId, example]);
  useEffect(() => {
    if (!shared) return;
    budgetInput(String(Math.max(defaults[market], shared.total)));
    setCustomBudget(false);
    setBatch({ ...clear, kept: { plan: shared.plan, index: 0 } });
    remember(undefined);
    select(0);
    exhausted(false);
    place({ [shared.plan.key]: { decor: { items: shared.extras } } });
  }, [shared, market]);
  useEffect(() => {
    reset((n) => n + 1);
    view(photo ? "photoTab" : failed ? "floor" : "3d");
  }, [photo, failed]);
  useEffect(() => {
    if (!sample) view(failed ? "floor" : "3d");
  }, [room, failed, sample]);
  function setBudget(next: string) {
    setCustomBudget(true);
    remember(undefined);
    budgetInput(next);
    setBatch({ ...clear, locked: batch.locked });
    startBatch();
  }
  function shuffle() {
    const shown = plans.map((p) => p.key);
    const seed = 1 + Math.floor(Math.random() * 2147483645);
    for (const exclude of [[...batch.exclude, ...shown], shown]) {
      if (
        studioPlans(products, { ...options, exclude, random: seeded(seed) })
          .length
      ) {
        remember({ batch, index, custom });
        setBatch({ locked: batch.locked, exclude, seed });
        startBatch();
        return;
      }
    }
    exhausted(true);
  }
  function pin(id: string) {
    if (anchorId === id && batch.locked.includes(id)) releaseStarter();
    if (!plan) {
      fresh();
      return;
    }
    const locked = batch.locked.includes(id)
      ? batch.locked.filter((k) => k !== id)
      : [...batch.locked, id];
    const currentIndex = plans.indexOf(plan);
    remember(undefined);
    setBatch({ ...clear, locked, kept: { plan, index: currentIndex } });
    select(currentIndex);
    exhausted(false);
  }
  function undoShuffle() {
    if (!previous) return;
    shuffleButton.current?.focus({ preventScroll: true });
    setBatch(previous.batch);
    select(previous.index);
    place(previous.custom);
    exhausted(false);
    remember(undefined);
  }
  const saved = plan && selectedIds.every((id) => ids.includes(id));
  const modes: View[] = photo ? ["photoTab", "3d", "floor"] : ["3d", "floor"];
  const current =
    mode === "photoTab" && !photo ? (failed ? "floor" : "3d") : mode;
  return (
    <div className={css.grid}>
      <div className={css.preview}>
        <div className={css.stage} data-mode={current}>
          <div className={css.tools}>
            <div
              className={css.switcher}
              role="group"
              aria-label={t("roomStudio")}
              style={
                {
                  "--views": modes.length,
                  "--selected": modes.indexOf(current),
                } as CSSProperties
              }
            >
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
              <span>{text(sample ? "demo" : scanned ? "scan" : "room")}</span>
              {room.w} × {room.d} × {room.h} cm <Icon name="edit" size={14} />
            </button>
          </div>
          {!failed && (
            <div className={css.scene} aria-hidden={current !== "3d"}>
              <Model
                key={
                  room.w + "-" + room.d + "-" + room.h + "-" + String(sample)
                }
                room={room}
                layout={edits?.layout || layout}
                active={current === "3d"}
                fail={fail}
              />
            </div>
          )}
          {current === "floor" && (
            <div className={css.surface}>
              <Floor
                key={plan?.key}
                room={room}
                layout={edits?.layout || layout}
                change={(next) => adjust({ layout: next })}
                reset={() => adjust({ layout: undefined })}
              />
            </div>
          )}
          {photo && (
            <div className={css.surface} hidden={current !== "photoTab"}>
              <Montage
                key={plan?.key + "-" + resetId}
                photo={photo}
                edits={edits?.photo}
                change={(next) => adjust({ photo: next })}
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
        <div className={css.choices} data-empty={!plan}>
          {!plan && (
            <p role="status" id="budget-hint">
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
          {plans.map((option, i) => (
            <button
              key={option.key}
              aria-pressed={plan === option}
              onClick={() => {
                if (plan !== option) select(i);
              }}
            >
              <span className={css.mini}>
                {option.items.map((p) => (
                  <img
                    key={p.model}
                    src={pieceImage(p.model)}
                    srcSet={"/thumb/pieces/" + p.model + ".webp 1x"}
                    decoding="async"
                    alt=""
                  />
                ))}
              </span>
              <span>
                {text("option")}
                {String.fromCharCode(65 + i)}
                <strong>
                  {format(roomTotal(option, custom[option.key]?.decor?.items))}
                </strong>
              </span>
              <i className={css.chosen}>
                <Icon name="check" size={12} />
              </i>
            </button>
          ))}
        </div>
      </div>
      <section className={css.panel}>
        {shared &&
          !customBudget &&
          batch.kept?.plan === shared.plan &&
          plan === shared.plan && (
            <p role="status" className={css.frameNote}>
              {text("shared")}
            </p>
          )}
        <div className={css.purpose}>
          <h2>{text("purpose")}</h2>
          <Link href={catalog} prefetch={false}>
            <a>
              {t("furnitureBrowse")} <Icon name="right" size={14} />
            </a>
          </Link>
        </div>
        <div className={css.intents}>
          {available.map((key) => (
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
        {starter && batch.locked.includes(starter.id) && (
          <button
            className={css.starter}
            type="button"
            onClick={() => pin(starter.id)}
            title={text("unpin")}
            aria-label={text("unpin") + " · " + starter.name}
          >
            <Icon name="pin" size={16} />
            <span>{text("pinned").replace("{0}", starter.name)}</span>
            <Icon name="close" size={15} />
          </button>
        )}
        <div className={css.row}>
          <label htmlFor="studio-budget">
            {text(starter && !customBudget ? "exampleBudget" : "budget")}
          </label>
          <div className={css.money}>
            {markets[market].symbol}
            <input
              id="studio-budget"
              aria-invalid={!budget || (!!min && budget < min)}
              aria-describedby={plan ? undefined : "budget-hint"}
              autoComplete="off"
              inputMode={market === "jp" ? "numeric" : "decimal"}
              maxLength={14}
              value={limit}
              onChange={(e) => setBudget(e.target.value)}
            />
          </div>
        </div>
        <div className={css.shuffle} data-updated={!!previous}>
          <button
            className={css.primary}
            ref={shuffleButton}
            disabled={!plan || done}
            onClick={shuffle}
          >
            <Icon key={batch.seed} name="shuffle" size={18} />
            {text("shuffle")}
          </button>
          {previous && (
            <button
              className={css.undo}
              onClick={undoShuffle}
              aria-label={text("undo")}
              title={text("undo")}
            >
              <Icon name="back" size={17} />
              {text("undo")}
            </button>
          )}
        </div>
        {done && <p role="status">{text("exhausted")}</p>}
        {(done || !plan) && !!batch.locked.length && (
          <button
            className={css.link}
            onClick={() => {
              releaseStarter();
              fresh();
            }}
          >
            {text("unlock")}
          </button>
        )}
        {plan && (
          <>
            <div className={css.row}>
              <h2>
                {text("list")} · {String.fromCharCode(65 + plans.indexOf(plan))}
              </h2>
              <PriceTag key={total} value={format(total)} />
            </div>
            <div className={css.meter} aria-hidden="true">
              <div style={{ transform: "scaleX(" + total / budget + ")" }} />
            </div>
            <small aria-live="polite" aria-atomic="true">
              <span className="sr-only">
                {text("option")}
                {String.fromCharCode(65 + plans.indexOf(plan))} ·{" "}
                {format(total)} ·{" "}
              </span>
              {text("left")} {format((cents(budget) - cents(total)) / 100)}
            </small>
            <ul>
              {plan.items.map(({ product: p, price, model }) => {
                const pinned = batch.locked.includes(p.id);
                const label = text(pinned ? "unpin" : "pin");
                return (
                  <li key={p.id}>
                    <Link href={productHref(p.id, market)} prefetch={false}>
                      <a target="_blank" rel="noopener noreferrer">
                        <img
                          src={pieceImage(model)}
                          srcSet={"/thumb/pieces/" + model + ".webp 1x"}
                          decoding="async"
                          alt=""
                        />
                        <span>
                          <strong>{p.name}</strong>
                          <small>
                            {productLabel(p)} · {p.size!.w} × {p.size!.d} ×{" "}
                            {p.size!.h} cm
                          </small>
                        </span>
                        <PriceTag
                          offer={p.offers.find((o) => o.key === market)}
                          value={format(price)}
                        />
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
            {local.length > 0 && (
              <div className={css.extras}>
                <a className={css.link} href="#room-decor">
                  <Icon name="plus" size={15} />
                  {text("decorJump")}
                  {extraItems.length > 0 && " · " + extraItems.length}
                </a>
                {extraItems.length > 0 && (
                  <span>{extraItems.map((item) => item.name).join(" · ")}</span>
                )}
              </div>
            )}
            {intent === "bedroom" && (
              <p className={css.frameNote}>{text("frameNotice")}</p>
            )}
            {!!batch.locked.length && (
              <button
                className={css.link}
                onClick={() => {
                  releaseStarter();
                  fresh();
                }}
              >
                {text("kept")} {batch.locked.length} · {text("unlock")}
              </button>
            )}
            <div className={css.planActions}>
              {saved ? (
                <Link href={"/saved?market=" + market}>
                  <a className={css.save} data-saved="true">
                    <Icon name="check" size={17} />
                    {text("saved")}
                    <Icon name="right" size={16} />
                  </a>
                </Link>
              ) : (
                <button className={css.save} onClick={() => add(selectedIds)}>
                  <Icon name="heart" size={18} />
                  {text("save")}
                </button>
              )}
              <ShareButton
                kind="room"
                market={market}
                title={[text(intent), t(market), format(total)].join(" · ")}
                path={sharePath(market, intent, plan, extras)}
                items={{
                  total: format(total),
                  rows: [
                    ...plan.items.map((i) => ({
                      name: i.product.name,
                      price: format(i.price),
                      ticket: !!priceTicket(
                        i.product.offers.find((o) => o.key === market)
                      ),
                      render: pieceImage(i.model),
                    })),
                    ...extraItems.map((row) => ({
                      name: row.name,
                      price: format(row.price),
                      ticket: !!priceTicket(row),
                    })),
                  ],
                }}
              />
            </div>
          </>
        )}
      </section>
      {plan && local.length > 0 && (
        <DecorShelf
          key={plan.key}
          market={market}
          choices={local}
          plan={plan}
          budget={budget}
          selection={edits?.decor}
          change={(decor) => adjust({ decor })}
        />
      )}
    </div>
  );
}
