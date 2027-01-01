import { RefObject, useEffect, useState } from "react";

// Browsers may download every lazy image in several rows of horizontally
// scrolling swatches. Observe their actual clip area with one shared observer.
const observers = new WeakMap<Element, () => void>();
let observer: IntersectionObserver | undefined;
export default function useNearPhoto(
  ref: RefObject<HTMLImageElement>,
  defer: boolean
) {
  const [seen, show] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!defer || seen || !node) return;
    if (!("IntersectionObserver" in window)) {
      show(true);
      return;
    }
    if (!observer)
      observer = new IntersectionObserver(
        (entries) => {
          for (const { target, isIntersecting } of entries) {
            if (isIntersecting) observers.get(target)?.();
          }
        },
        { rootMargin: "260px 0px" }
      );
    observers.set(node, () => show(true));
    observer.observe(node);
    return () => {
      observer?.unobserve(node);
      observers.delete(node);
    };
  }, [defer, seen, ref]);
  return !defer || seen;
}
