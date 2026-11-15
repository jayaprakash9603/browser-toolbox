import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { ArrowDown, Loader, LoaderCircle } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  NO_ZOOM,
  PULL_TO_REFRESH,
  flingOvershoot,
  rubberBand,
  stretchScale,
  type OverscrollEffect,
  type Zoom,
} from "../gestures";

const SPRING_BACK_MS = 380;
const FLING_OUT_MS = 140;
/** A refresh that hasn't finished loading by then stops spinning anyway. */
const REFRESH_TIMEOUT_MS = 10_000;
/** How far down the page waits while an iPhone refreshes. */
const IOS_REFRESH_HOLD = 60;

export type TouchFeelSettings = {
  os: "ios" | "android";
  effect: OverscrollEffect;
  /** Pulling down at the top reloads. */
  pull: boolean;
};

type Shift = { y: number; stretch: number; fromBottom: boolean };
const NO_SHIFT: Shift = { y: 0, stretch: 1, fromBottom: false };

type Pull = { progress: number; refreshing: boolean; offset: number };

type FrameMessage = {
  __msimZoom?: Zoom;
  __msimOverscroll?: { phase: "pull" | "release" | "fling"; amount: number; pull: boolean };
  __msimAlt?: boolean;
};

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * The phone's feel around a device's page: the visual viewport zoom and the rubber band or
 * stretch past the edges are drawn by moving the frame, pull-to-refresh by a spinner over it,
 * and holding Alt shows two fingers that pinch. The page reports its gestures; this draws them.
 */
export function TouchFeel({
  iframeRef,
  feel,
  displayZoom,
  loadKey,
}: {
  iframeRef: RefObject<HTMLIFrameElement | null>;
  feel: TouchFeelSettings | null;
  /** The simulator's zoom of the device. */
  displayZoom: number;
  /** Changes with each new page, which starts unzoomed. */
  loadKey: string;
}) {
  const zoom = useRef<Zoom>(NO_ZOOM);
  const shift = useRef<Shift>(NO_SHIFT);
  const animation = useRef(0);
  const feelRef = useRef(feel);
  const [pull, setPull] = useState<Pull | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [alt, setAlt] = useState(false);
  const displayZoomRef = useRef(displayZoom);
  useEffect(() => {
    feelRef.current = feel;
  });

  const post = (message: object) => iframeRef.current?.contentWindow?.postMessage(message, "*");

  const apply = () => {
    const el = iframeRef.current;
    if (!el) return;
    const { scale, x, y } = zoom.current;
    const { y: dy, stretch, fromBottom } = shift.current;
    const parts: string[] = [];
    if (dy) parts.push(`translateY(${dy}px)`);
    if (stretch !== 1) {
      if (fromBottom) parts.push(`translateY(${el.clientHeight * (1 - stretch)}px)`);
      parts.push(`scaleY(${stretch})`);
    }
    if (scale !== 1 || x || y) parts.push(`scale(${scale}) translate(${-x}px, ${-y}px)`);
    el.style.transformOrigin = "0 0";
    el.style.transform = parts.join(" ");
  };

  const animateShift = (to: Shift, ms: number, then?: () => void) => {
    cancelAnimationFrame(animation.current);
    const from = shift.current;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const e = easeOut(t);
      shift.current = {
        y: from.y + (to.y - from.y) * e,
        stretch: from.stretch + (to.stretch - from.stretch) * e,
        fromBottom: to.stretch !== 1 ? to.fromBottom : from.fromBottom,
      };
      apply();
      if (t < 1) animation.current = requestAnimationFrame(step);
      else then?.();
    };
    animation.current = requestAnimationFrame(step);
  };

  // A new page starts unzoomed and in place, and ends a refresh.
  useEffect(() => {
    cancelAnimationFrame(animation.current);
    zoom.current = NO_ZOOM;
    shift.current = NO_SHIFT;
    apply();
    clearTimeout(refreshTimer.current);
    setPull(null);
    const el = iframeRef.current;
    const loaded = () => {
      zoom.current = NO_ZOOM;
      if (shift.current.y || shift.current.stretch !== 1) animateShift(NO_SHIFT, SPRING_BACK_MS);
      else apply();
      clearTimeout(refreshTimer.current);
      setPull(null);
      post({ __msimDisplayZoom: displayZoomRef.current });
    };
    el?.addEventListener("load", loaded);
    return () => el?.removeEventListener("load", loaded);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadKey]);

  useEffect(() => {
    displayZoomRef.current = displayZoom;
    post({ __msimDisplayZoom: displayZoom });
  });

  useEffect(() => {
    const height = () => iframeRef.current?.clientHeight ?? 800;
    const onMessage = (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = event.data as FrameMessage | null;
      const current = feelRef.current;
      if (!data || !current) return;
      if (data.__msimZoom) {
        zoom.current = data.__msimZoom;
        apply();
      } else if (typeof data.__msimAlt === "boolean") {
        setAlt(data.__msimAlt);
      } else if (data.__msimOverscroll) {
        const { phase, amount, pull: pageAllows } = data.__msimOverscroll;
        const refreshes = current.pull && pageAllows && amount > 0;
        if (phase === "pull") {
          cancelAnimationFrame(animation.current);
          if (refreshes) {
            setPull((p) =>
              p?.refreshing
                ? p
                : { progress: amount / PULL_TO_REFRESH, refreshing: false, offset: 0 },
            );
          } else setPull((p) => (p?.refreshing ? p : null));
          // Android draws its spinner over the page rather than pulling the page down.
          if (refreshes && current.os === "android") shift.current = NO_SHIFT;
          else if (current.effect === "bounce" || (refreshes && current.os === "ios")) {
            shift.current = { ...NO_SHIFT, y: rubberBand(amount, height()) };
          } else if (current.effect === "stretch") {
            shift.current = {
              y: 0,
              stretch: stretchScale(amount, height()),
              fromBottom: amount < 0,
            };
          }
          apply();
        } else if (phase === "release") {
          if (refreshes && amount >= PULL_TO_REFRESH) {
            setPull({ progress: 1, refreshing: true, offset: 0 });
            if (current.os === "ios")
              animateShift({ ...NO_SHIFT, y: IOS_REFRESH_HOLD }, SPRING_BACK_MS);
            else animateShift(NO_SHIFT, SPRING_BACK_MS);
            post({ __msimReload: true });
            clearTimeout(refreshTimer.current);
            refreshTimer.current = setTimeout(() => {
              setPull(null);
              animateShift(NO_SHIFT, SPRING_BACK_MS);
            }, REFRESH_TIMEOUT_MS);
          } else {
            setPull((p) => (p?.refreshing ? p : null));
            animateShift(NO_SHIFT, SPRING_BACK_MS);
          }
        } else if (phase === "fling" && current.effect !== "none") {
          if (shift.current.y || shift.current.stretch !== 1) return;
          const out = flingOvershoot(amount);
          const to =
            current.effect === "bounce"
              ? { ...NO_SHIFT, y: rubberBand(out, height()) }
              : { y: 0, stretch: stretchScale(out * 2, height()), fromBottom: out < 0 };
          animateShift(to, FLING_OUT_MS, () => animateShift(NO_SHIFT, SPRING_BACK_MS));
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iframeRef]);

  // A frame that moves under the pointer while it's pulled can miss the button being let go.
  useEffect(() => {
    if (!feel) return;
    const up = () => post({ __msimPointerUp: true });
    window.addEventListener("pointerup", up);
    return () => window.removeEventListener("pointerup", up);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feel]);

  useEffect(() => {
    if (!feel) return;
    const key = (down: boolean) => (event: KeyboardEvent) => {
      if (event.key === "Alt") setAlt(down);
    };
    const onDown = key(true);
    const onUp = key(false);
    const onBlur = () => setAlt(false);
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [feel]);

  useEffect(
    () => () => {
      cancelAnimationFrame(animation.current);
      clearTimeout(refreshTimer.current);
    },
    [],
  );

  if (!feel) return null;
  return (
    <>
      {pull && <PullSpinner os={feel.os} pull={pull} shiftY={shift.current.y} />}
      <PinchFingers active={alt} post={post} />
    </>
  );
}

function PullSpinner({ os, pull, shiftY }: { os: "ios" | "android"; pull: Pull; shiftY: number }) {
  const { progress, refreshing } = pull;
  if (os === "ios") {
    const gap = refreshing ? IOS_REFRESH_HOLD : Math.max(shiftY, 0);
    return (
      <div
        aria-hidden
        data-pull-spinner
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center text-neutral-500"
        style={{ top: Math.max(0, gap / 2 - 12), opacity: refreshing ? 1 : Math.min(1, progress) }}
      >
        <Loader
          className={cn("size-6", refreshing && "animate-spin")}
          style={refreshing ? undefined : { transform: `rotate(${progress * 360}deg)` }}
        />
      </div>
    );
  }
  const top = refreshing ? 64 : Math.min(progress, 1.4) * 80 - 40;
  return (
    <div
      aria-hidden
      data-pull-spinner
      className="pointer-events-none absolute left-1/2 z-10 grid size-10 -translate-x-1/2 place-items-center rounded-full bg-white text-[#0b57d0] shadow-[0_1px_4px_rgba(0,0,0,.3)]"
      style={{ top, opacity: refreshing ? 1 : Math.min(1, progress * 1.5) }}
    >
      {refreshing ? (
        <LoaderCircle className="size-6 animate-spin" />
      ) : (
        <ArrowDown
          className="size-5"
          style={{
            transform: `rotate(${Math.min(progress, 1) * 180}deg)`,
            opacity: progress >= 1 ? 1 : 0.6,
          }}
        />
      )}
    </div>
  );
}

type Fingers = { u: number; v: number };

/**
 * While Alt is held, two fingers mirrored around the middle of the screen, as in the iOS
 * Simulator. Dragging moves them apart or together, and the page is pinched.
 */
function PinchFingers({ active, post }: { active: boolean; post: (message: object) => void }) {
  const [at, setAt] = useState<Fingers | null>(null);
  const gesture = useRef<{ distance: number; id: number } | null>(null);

  const locate = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const u = (event.clientX - rect.left) / rect.width;
    const v = (event.clientY - rect.top) / rect.height;
    const distance = Math.hypot((2 * u - 1) * rect.width, (2 * v - 1) * rect.height);
    return { u, v, distance };
  };
  const points = ({ u, v }: Fingers) => [
    [u, v],
    [1 - u, 1 - v],
  ];

  if (!active && !gesture.current) return null;
  return (
    <div
      data-pinch-fingers
      className="absolute inset-0 z-20 cursor-none"
      // The device can be dragged to reorder it; a pinch mustn't start that.
      onDragStart={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onMouseDown={(event) => event.preventDefault()}
      onPointerMove={(event) => {
        const { u, v, distance } = locate(event);
        setAt({ u, v });
        const current = gesture.current;
        if (!current || current.id !== event.pointerId) return;
        post({
          __msimPinch: {
            phase: "move",
            points: points({ u, v }),
            ratio: distance / Math.max(1, current.distance),
          },
        });
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const { u, v, distance } = locate(event);
        gesture.current = { distance, id: event.pointerId };
        setAt({ u, v });
        post({ __msimPinch: { phase: "start", points: points({ u, v }), ratio: 1 } });
      }}
      onPointerUp={(event) => {
        if (gesture.current?.id !== event.pointerId) return;
        gesture.current = null;
        post({ __msimPinch: { phase: "end", points: at ? points(at) : [], ratio: 1 } });
        if (!active) setAt(null);
      }}
      onPointerLeave={() => {
        if (!gesture.current) setAt(null);
      }}
    >
      {at &&
        points(at).map(([u, v], i) => (
          <span
            key={i}
            data-finger
            className={cn(
              "pointer-events-none absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/90 shadow",
              gesture.current ? "bg-neutral-900/45" : "bg-neutral-900/25",
            )}
            style={{ left: `${u! * 100}%`, top: `${v! * 100}%` }}
          />
        ))}
    </div>
  );
}
