import Image from "next/image";
import { CategoryColorMap } from "@/const";
import type { PageData } from "@/utils/catalog";

export default function Banner({
  room,
  heading,
}: Pick<PageData, "room" | "heading">) {
  return (
    <header
      style={{ backgroundColor: CategoryColorMap[room] }}
      className="rounded-xl bg-cover bg-[url('/hero-bg.png')] lg:bg-[url('/hero-bg-lg.png')] text-center text-white overflow-hidden"
    >
      <div className="py-8 px-3 bg-black/40">
        <div className="flex justify-center items-center gap-2">
          <Image
            unoptimized
            width={14}
            height={30}
            src="/icons/award-left.svg"
            alt=""
          />
          <span>
            {room === "all" ? "IKEA Low Price · 中国大陆" : "宜家低价好物"}
          </span>
          <Image
            unoptimized
            width={14}
            height={30}
            src="/icons/award-right.svg"
            alt=""
          />
        </div>
        <h1 className="text-2xl sm:text-4xl mt-2">{heading}</h1>
      </div>
    </header>
  );
}
