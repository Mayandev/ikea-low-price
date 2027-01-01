import { useEffect, useMemo, useRef, useState } from "react";
import {
  arPath,
  arVariant,
  defaultGap,
  gaps,
  layout,
  Measured,
  parseScene,
  placementNote,
  resolveScene,
} from "@/ar";
import { axes } from "@/fit";
import { useLocale } from "@/i18n";
import { event as track } from "@/utils/ga";
import { formatId, Market } from "@/world";
import {
  createModel,
  invalidateScene,
  Model,
  matches,
  resetView,
} from "./arModel";
import ArShare from "./ArShare";
import ArPlan from "./ArPlan";
import { Icon } from "./Icon";

type Props = { options: Measured[]; market: Market; saved?: boolean };
const names = { w: "fitWidth", d: "fitDepth", h: "fitHeight" } as const;

export default function ArViewer({ options, market, saved }: Props) {
  const { t } = useLocale();
  const [shared, setShared] = useState(
    () => !saved && parseScene(location.hash)
  );
  const [extras, setExtras] = useState<Measured[]>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    if (!shared || !shared.ids.length) return;
    const controller = new AbortController();
    setError(false);
    fetch("/browse/" + market + ".json", {
      signal: controller.signal,
      referrerPolicy: "no-referrer",
    })
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then((products) => {
        if (!controller.signal.aborted)
          setExtras(resolveScene(shared.ids, products, market));
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [shared, market, attempt]);

  if (shared && shared.ids.length && !extras)
    return (
      <div className="ar-wait" role="status">
        {error ? (
          <>
            <p>{t("arMissing")}</p>
            <button type="button" onClick={() => retry(attempt + 1)}>
              {t("retry")}
            </button>
            <button type="button" onClick={() => setShared(false)}>
              {t("arSingle")}
            </button>
          </>
        ) : (
          t("loading")
        )}
      </div>
    );
  const initial = extras
    ? [options[0], ...extras]
    : options.slice(0, saved ? 2 : 1);
  return (
    <Arrangement
      initial={initial}
      choices={saved ? options : undefined}
      market={market}
      initialGap={shared ? shared.gap : defaultGap}
    />
  );
}

function Arrangement({
  initial,
  choices,
  market,
  initialGap,
}: {
  initial: Measured[];
  choices?: Measured[];
  market: Market;
  initialGap: number;
}) {
  const { t, productLabel, url, locale, join } = useLocale();
  const [items, select] = useState(initial);
  const [plan, setPlan] = useState(false);
  const [gap, setGap] = useState(initialGap);
  const group = items.length > 1;
  const scene = useMemo(() => layout(items, gap), [items, gap]);
  const notes = Array.from(new Set(items.map(placementNote)));
  const link = url(arPath(items, market, gap));
  const description = (p: Measured) =>
    arVariant(p, market, locale) || productLabel(p);
  const label = group ? join(items.map((p) => p.name)) : description(items[0]);
  const name = (p: Measured) =>
    locale === "zh-CN" && p.cnName ? p.cnName : p.name;
  return (
    <div className="ar-content">
      <div className="ar-side">
        <header>
          <div>
            <Icon name="cube" size={18} /> {t(group ? "arGroup" : "arHome")}
          </div>
          <h2>{group ? t("arTogether") : name(items[0])}</h2>
          {!choices && (
            <p>
              {label}
              {!group && " · " + formatId(items[0].id)}
            </p>
          )}
        </header>
        {group && (
          <div className="ar-edit">
            {choices &&
              [0, 1, 2].map((i) => (
                <label key={i}>
                  <span>{i + 1}</span>
                  <select
                    aria-label={t("arSlot", i + 1)}
                    value={items[i]?.id || ""}
                    onChange={(event) => {
                      const p = choices.find(
                        (c) => c.id === event.target.value
                      );
                      const next = items.slice();
                      if (p) next[i] = p;
                      else next.splice(i, 1);
                      select(next);
                    }}
                  >
                    {i === 2 && (
                      <option value="">
                        {items[i] ? t("remove") : t("arThird")}
                      </option>
                    )}
                    {choices.map((p) => (
                      <option key={p.id} value={p.id}>
                        {name(p)} · {description(p)} · {formatId(p.id)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            <label className="ar-gap">
              {t("arGap")}
              <select
                value={gap}
                onChange={(event) => setGap(Number(event.target.value))}
              >
                {gaps.map((value) => (
                  <option key={value} value={value}>
                    {value} cm
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <dl className="ar-dims" aria-live="polite">
          {axes.map((axis) => (
            <div key={axis}>
              <dt>{t(names[axis])}</dt>
              <dd>
                {scene.size[axis].toLocaleString(locale)} <small>cm</small>
              </dd>
            </div>
          ))}
        </dl>
        <p className="ar-note">
          {notes.map((note) => note && <strong key={note}>{t(note)} </strong>)}
          {t("arInfo")} {t("arVerify")}
        </p>
      </div>
      <Preview
        key={link}
        scene={scene}
        plan={plan}
        togglePlan={() => setPlan(!plan)}
        market={market}
        link={link}
        label={label}
        badge={group ? t("arGroup") : t("arModel")}
      />
    </div>
  );
}

function Preview({
  scene,
  plan,
  togglePlan,
  link,
  label,
  market,
  badge,
}: {
  scene: ReturnType<typeof layout>;
  plan: boolean;
  togglePlan: () => void;
  link: string;
  label: string;
  market: Market;
  badge: string;
}) {
  const { t } = useLocale();
  const mount = useRef<HTMLDivElement>(null);
  const model = useRef<Model>();
  const [attempt, retry] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [supported, setSupported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const mobile =
    (navigator.maxTouchPoints > 0 && matchMedia("(pointer: coarse)").matches) ||
    /Android|iPhone|iPad/i.test(navigator.userAgent);
  const ready = state === "ready";
  const quickLook =
    state === "error" &&
    scene.parts.length === 1 &&
    document.createElement("a").relList.supports?.("ar");

  useEffect(() => {
    let disposed = false;
    let poll: number;
    function fail() {
      if (disposed) return;
      window.clearInterval(poll);
      window.clearTimeout(timeout);
      if (model.current) invalidateScene(scene);
      setState("error");
      setSupported(false);
      model.current?.remove();
      model.current = undefined;
    }
    const timeout = window.setTimeout(fail, 30000);
    createModel(scene, label + " · " + badge)
      .then((element) => {
        if (disposed || !mount.current) return;
        model.current = element;
        const valid = () => !disposed && model.current === element;
        const detect = () => {
          if (valid()) setSupported(element.canActivateAR);
        };
        element.addEventListener("ar-status", (event) => {
          if (valid() && (event as CustomEvent).detail.status === "failed") {
            setFailed(true);
            window.setTimeout(detect, 0);
          }
        });
        element.addEventListener("error", fail);
        element.addEventListener(
          "load",
          async () => {
            if (!valid()) return;
            try {
              if (!matches(element, scene)) return fail();
              // Account for all offsets before displaying a group.
              if (scene.parts.length > 1) await element.updateFraming();
              if (!valid()) return;
              element.jumpCameraToGoal();
              window.clearTimeout(timeout);
              setState("ready");
              detect();
              // The WebXR capability check can finish after the GLB is cached.
              let remaining = 20;
              poll = window.setInterval(() => {
                detect();
                if (element.canActivateAR || --remaining <= 0)
                  window.clearInterval(poll);
              }, 250);
            } catch {
              fail();
            }
          },
          { once: true }
        );
        mount.current.appendChild(element);
      })
      .catch(fail);
    return () => {
      disposed = true;
      window.clearInterval(poll);
      window.clearTimeout(timeout);
      model.current?.remove();
      model.current = undefined;
    };
  }, [scene, label, badge, attempt]);

  function launch() {
    const el = model.current;
    if (!el || !el.canActivateAR || busy) return;
    setBusy(true);
    setFailed(false);
    track("launch_ar", { market, item_count: scene.parts.length });
    el.activateAR()
      .catch(() => {
        if (el === model.current) setFailed(true);
      })
      .finally(() => {
        if (el === model.current) setBusy(false);
      });
  }
  return (
    <>
      <div
        className="ar-stage"
        data-state={state}
        data-single={scene.parts.length === 1 || undefined}
        data-plan={plan || state === "error"}
      >
        <div ref={mount} className="ar-canvas" />
        {(plan || state === "error") && <ArPlan scene={scene} />}
        <span className="ar-badge">
          {plan || state === "error" ? t("arPlan") : badge}
        </span>
        {state !== "error" && (
          <button className="ar-switch" type="button" onClick={togglePlan}>
            <Icon name={plan ? "cube" : "ruler"} size={16} />
            {t(plan ? "ar3D" : "arPlan")}
          </button>
        )}
        {!plan && ready && (
          <>
            <div className="ar-hint">
              <Icon name="orbit" size={17} /> {t("arRotate")}
            </div>
            <button
              className="ar-reset"
              type="button"
              title={t("arReset")}
              aria-label={t("arReset")}
              onClick={() => model.current && resetView(model.current)}
            >
              <Icon name="reset" size={18} />
            </button>
          </>
        )}
        {!plan && state === "loading" && (
          <div role="status" className="ar-wait">
            {t("loading")}
          </div>
        )}
        {state === "error" && (
          <button
            className="ar-switch"
            type="button"
            onClick={() => {
              if (plan) togglePlan();
              setFailed(false);
              setState("loading");
              retry(attempt + 1);
            }}
          >
            <Icon name="reset" size={16} />
            {t("retry")}
          </button>
        )}
      </div>
      <div className="ar-actions">
        {state === "error" && (
          <p className="ar-error" role="status">
            {t("arUnavailable")}
          </p>
        )}
        {supported || quickLook ? (
          <>
            {quickLook ? (
              <a
                className="ar-place"
                rel="ar"
                href={scene.parts[0].path + ".usdz#allowsContentScaling=0"}
              >
                {/* Quick Look requires an image child. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt=""
                  src="/favicon/favicon-48x48.png?v=2"
                  width="20"
                  height="20"
                />
                {t("arPlace")}
              </a>
            ) : (
              <button
                className="ar-place"
                type="button"
                onClick={launch}
                disabled={busy}
              >
                <Icon name="cube" />
                {busy ? t("loading") : t("arPlace")}
              </button>
            )}
            <p role="status">{t(failed ? "arFailed" : "arFloor")}</p>
          </>
        ) : (
          <>
            {mobile && state !== "loading" && (
              <p role="status">{t(failed ? "arFailed" : "arUnsupported")}</p>
            )}
            {(!mobile || state !== "loading") && (
              <ArShare link={link} desktop={!mobile} />
            )}
          </>
        )}
      </div>
    </>
  );
}
