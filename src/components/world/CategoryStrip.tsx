import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/i18n";
import { Icon, IconName } from "./Icon";

export const categories: [string, IconName][] = [
  ["全部", "all"],
  ["家具", "furniture"],
  ["收纳", "storage"],
  ["餐厨", "kitchen"],
  ["装饰", "decor"],
  ["灯具", "lamp"],
  ["纺织", "textile"],
  ["其他", "other"],
];

type Props = { category: string; select: (category: string) => void };

export default function CategoryStrip({ category, select }: Props) {
  const { t, label, locale } = useLocale();
  const strip = useRef<HTMLElement>(null);
  const [before, setBefore] = useState(false);
  const [after, setAfter] = useState(false);
  useEffect(() => {
    const el = strip.current!;
    function measure() {
      setBefore(el.scrollLeft > 1);
      setAfter(el.scrollWidth - el.clientWidth - el.scrollLeft > 1);
    }
    function reveal() {
      const selected = el.querySelector<HTMLButtonElement>(
        '[aria-pressed="true"]'
      );
      if (selected) {
        const left = selected.offsetLeft - el.scrollLeft;
        // Keep the active category clear of the two scroll affordances.
        if (left < 30 || left + selected.offsetWidth > el.clientWidth - 30)
          el.scrollLeft =
            selected.offsetLeft - (el.clientWidth - selected.offsetWidth) / 2;
      }
      measure();
    }
    reveal();
    el.addEventListener("scroll", measure);
    const observer = new ResizeObserver(reveal);
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [category, locale]);
  function page(direction: number) {
    const el = strip.current!;
    el.scrollBy({ left: direction * (el.clientWidth - 66) });
  }
  return (
    <div className="category-strip">
      {before && (
        <button
          className="scroll-start"
          type="button"
          aria-label={t("previousCategories")}
          onClick={() => page(-1)}
        >
          <Icon name="right" size={16} />
        </button>
      )}
      <nav className="cats" ref={strip} aria-label={t("directory")}>
        {categories.map(([c, icon]) => (
          <button
            type="button"
            key={c}
            aria-pressed={category === c}
            onClick={() => select(c)}
          >
            <Icon name={icon} size={18} />
            {label(c)}
          </button>
        ))}
      </nav>
      {after && (
        <button
          className="scroll-end"
          type="button"
          aria-label={t("nextCategories")}
          onClick={() => page(1)}
        >
          <Icon name="right" size={16} />
        </button>
      )}
    </div>
  );
}
