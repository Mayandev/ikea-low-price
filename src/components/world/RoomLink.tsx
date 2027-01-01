import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/i18n";
import { Attitude, roomTilt } from "@/roomTilt";
import type { Market } from "@/world";
import { Icon } from "./Icon";

type Tilt = "static" | "pointer" | "off" | "asking" | "on" | "failed";
type OrientationAPI = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<PermissionState>;
};

export default function RoomLink({ market }: { market: Market }) {
  const { t } = useLocale();
  const art = useRef<HTMLPictureElement>(null);
  const [tilt, setTilt] = useState<Tilt>("static");
  const enabled = tilt === "on";
  const stationary = tilt === "static";

  async function toggle() {
    if (enabled) return setTilt("off");
    setTilt("asking");
    try {
      // Safari needs this call directly in the tap handler.
      const api = window.DeviceOrientationEvent as OrientationAPI;
      const allowed =
        !api.requestPermission || (await api.requestPermission()) === "granted";
      setTilt((state) =>
        state === "asking" ? (allowed ? "on" : "failed") : state
      );
    } catch {
      setTilt((state) => (state === "asking" ? "failed" : state));
    }
  }

  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    function update() {
      if (reduced.matches) return setTilt("static");
      setTilt(
        window.isSecureContext &&
          (navigator.maxTouchPoints > 0 ||
            matchMedia("(pointer: coarse)").matches) &&
          typeof window.DeviceOrientationEvent !== "undefined"
          ? "off"
          : "pointer"
      );
    }
    update();
    if (!reduced.addEventListener) {
      reduced.addListener(update);
      return () => reduced.removeListener(update);
    }
    reduced.addEventListener("change", update);
    return () => reduced.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (tilt !== "failed") return;
    const id = window.setTimeout(() => setTilt("off"), 3600);
    return () => window.clearTimeout(id);
  }, [tilt]);

  useEffect(() => {
    if (stationary) return;
    const picture = art.current!;
    const banner = picture.closest("section")!;
    let frame = 0;
    let origin: Attitude | undefined;
    let calibratingUntil = 0;
    let timeout: number;
    let visible = true;

    // Coalesce high-frequency input without re-rendering the product list.
    function move(x: number, y: number) {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        picture.style.setProperty("--room-x", x.toFixed(2));
        picture.style.setProperty("--room-y", y.toFixed(2));
      });
    }
    function reset() {
      cancelAnimationFrame(frame);
      origin = undefined;
      picture.style.removeProperty("--room-x");
      picture.style.removeProperty("--room-y");
    }
    function point(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      const rect = banner.getBoundingClientRect();
      const axis = (n: number) => Math.max(-1, Math.min(1, n * 2 - 1));
      move(
        axis((event.clientX - rect.left) / rect.width),
        axis((event.clientY - rect.top) / rect.height)
      );
    }
    function orient({ beta, gamma }: DeviceOrientationEvent) {
      if (beta == null || gamma == null || !Number.isFinite(beta + gamma))
        return;
      const angle = screen.orientation?.angle ?? window.orientation ?? 0;
      const current = { beta, gamma, angle };
      if (origin && angle !== origin.angle) {
        // Let the phone settle after a portrait/landscape change.
        calibratingUntil = performance.now() + 250;
        reset();
      }
      if (!origin) {
        if (performance.now() < calibratingUntil) return;
        window.clearTimeout(timeout);
        origin = current;
        return;
      }
      const [x, y] = roomTilt(origin, current);
      move(x, y);
    }
    function listen() {
      window.removeEventListener("deviceorientation", orient);
      window.clearTimeout(timeout);
      reset();
      if (enabled && visible && !document.hidden) {
        window.addEventListener("deviceorientation", orient);
        timeout = window.setTimeout(() => setTilt("failed"), 3000);
      }
    }
    let observer: IntersectionObserver | undefined;
    if (enabled && "IntersectionObserver" in window) {
      observer = new IntersectionObserver(([entry]) => {
        if (visible === entry.isIntersecting) return;
        visible = entry.isIntersecting;
        listen();
      });
      observer.observe(banner);
    }
    if (!enabled) {
      banner.addEventListener("pointermove", point);
      banner.addEventListener("pointerleave", reset);
      banner.addEventListener("pointercancel", reset);
    }
    listen();
    document.addEventListener("visibilitychange", listen);
    window.addEventListener("blur", reset);
    return () => {
      observer?.disconnect();
      banner.removeEventListener("pointermove", point);
      banner.removeEventListener("pointerleave", reset);
      banner.removeEventListener("pointercancel", reset);
      document.removeEventListener("visibilitychange", listen);
      window.removeEventListener("blur", reset);
      window.removeEventListener("deviceorientation", orient);
      window.clearTimeout(timeout);
      reset();
    };
  }, [enabled, stationary]);

  return (
    <div className="discovery-studio">
      <Link href={"/room-studio?market=" + market} prefetch={false}>
        <a className="discovery-room">
          <picture ref={art}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/studio/sofa-738.webp"
              srcSet="/studio/sofa-738.webp 738w, /studio/sofa-1476.webp 1476w"
              sizes="(max-width: 960px) min(53vw, 378px), min(46vw, 595px)"
              alt=""
              width={1476}
              height={744}
              {...{ fetchpriority: "high" }}
            />
          </picture>
          <span>
            <Icon name="cube" size={18} />
            {t("roomStudio")} <Icon name="right" size={14} />
          </span>
        </a>
      </Link>
      {!stationary && tilt !== "pointer" && (
        <button
          type="button"
          className="discovery-tilt"
          onClick={toggle}
          disabled={tilt === "asking"}
          aria-pressed={enabled}
          aria-label={t("roomTilt")}
          title={t("roomTilt")}
        >
          <Icon name="tilt" size={18} />
        </button>
      )}
      {tilt === "failed" && (
        <div className="discovery-tilt-note" role="status">
          {t("roomTiltFailed")}
        </div>
      )}
    </div>
  );
}
