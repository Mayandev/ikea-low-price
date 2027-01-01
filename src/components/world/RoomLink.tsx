import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/i18n";
import { Attitude, initialRoomTilt, roomTilt } from "@/roomTilt";
import type { Market } from "@/world";
import { Icon } from "./Icon";

type Tilt =
  | ReturnType<typeof initialRoomTilt>
  | "asking"
  | "starting"
  | "on"
  | "failed";
const tiltKey = "furniradar.roomTilt";

function rememberTilt(value: "on" | "off") {
  try {
    localStorage.setItem(tiltKey, value);
  } catch {
    // The current page can still switch modes when storage is disabled.
  }
}

type OrientationAPI = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<PermissionState>;
};

export default function RoomLink({ market }: { market: Market }) {
  const { t } = useLocale();
  const art = useRef<HTMLPictureElement>(null);
  const [tilt, setTilt] = useState<Tilt>("static");
  // Keep the same listener and calibration when the first reading arrives.
  const listening = tilt === "auto" || tilt === "starting" || tilt === "on";
  const stationary = tilt === "static";

  async function toggle() {
    if (tilt === "on") {
      rememberTilt("off");
      return setTilt("off");
    }
    setTilt("asking");
    try {
      // Safari needs this call directly in the tap handler.
      const api = window.DeviceOrientationEvent as OrientationAPI;
      const allowed =
        !api.requestPermission || (await api.requestPermission()) === "granted";
      if (allowed) rememberTilt("on");
      setTilt((state) =>
        state === "asking" ? (allowed ? "starting" : "failed") : state
      );
    } catch {
      setTilt((state) => (state === "asking" ? "failed" : state));
    }
  }

  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    function update() {
      const touch =
        navigator.maxTouchPoints > 0 || matchMedia("(pointer: coarse)").matches;
      const canListen =
        window.isSecureContext && touch && !!window.DeviceOrientationEvent;
      let preference = null;
      try {
        if (canListen) preference = localStorage.getItem(tiltKey);
      } catch {}
      setTilt(initialRoomTilt(reduced.matches, canListen, preference));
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
    let frame: number | undefined;
    let targetX = 0;
    let targetY = 0;
    let origin: Attitude | undefined;
    let calibratingUntil = 0;
    let timeout: number;
    let visible = true;

    // Coalesce high-frequency input without re-rendering the product list.
    function move(x: number, y: number) {
      if (targetX === x && targetY === y) return;
      targetX = x;
      targetY = y;
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        picture.style.setProperty("--room-x", targetX.toFixed(2));
        picture.style.setProperty("--room-y", targetY.toFixed(2));
      });
    }
    function reset() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      targetX = targetY = 0;
      origin = undefined;
      picture.style.removeProperty("--room-x");
      picture.style.removeProperty("--room-y");
    }
    function point(event: PointerEvent) {
      if (event.pointerType !== "mouse" || origin) return;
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
        setTilt((state) =>
          state === "auto" || state === "starting" ? "on" : state
        );
        return;
      }
      const [x, y] = roomTilt(origin, current);
      move(x, y);
    }
    function listen() {
      window.removeEventListener("deviceorientation", orient);
      window.clearTimeout(timeout);
      reset();
      if (listening && visible && !document.hidden) {
        window.addEventListener("deviceorientation", orient);
        // Missing sensors and expired grants should be silent on page load.
        timeout = window.setTimeout(() => {
          setTilt((state) => (state === "starting" ? "failed" : "off"));
        }, 3000);
      }
    }
    let observer: IntersectionObserver | undefined;
    if (listening && "IntersectionObserver" in window) {
      observer = new IntersectionObserver(([entry]) => {
        if (visible === entry.isIntersecting) return;
        visible = entry.isIntersecting;
        listen();
      });
      observer.observe(banner);
    }
    function leave(event: PointerEvent) {
      if (event.pointerType === "mouse" && !origin) reset();
    }
    banner.addEventListener("pointermove", point);
    banner.addEventListener("pointerleave", leave);
    banner.addEventListener("pointercancel", leave);
    listen();
    document.addEventListener("visibilitychange", listen);
    window.addEventListener("blur", reset);
    return () => {
      observer?.disconnect();
      banner.removeEventListener("pointermove", point);
      banner.removeEventListener("pointerleave", leave);
      banner.removeEventListener("pointercancel", leave);
      document.removeEventListener("visibilitychange", listen);
      window.removeEventListener("blur", reset);
      window.removeEventListener("deviceorientation", orient);
      window.clearTimeout(timeout);
      reset();
    };
  }, [listening, stationary]);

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
          disabled={tilt === "asking" || tilt === "starting"}
          aria-pressed={tilt === "on"}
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
