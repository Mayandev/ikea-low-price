import Link from "next/link";
import { CategoryMap, roomPath } from "@/const";
import type { RoomType } from "@/types";

export default function Category({ room }: { room: RoomType }) {
  return (
    <nav
      aria-label="按房间浏览"
      className="flex gap-2 overflow-x-auto py-5 sm:flex-wrap"
    >
      {(Object.keys(CategoryMap) as RoomType[]).map((key) => (
        <Link key={key} href={roomPath(key)} prefetch={false}>
          <a
            aria-current={key === room ? "page" : undefined}
            className={`rounded-full px-4 py-2 shrink-0 text-sm hover:underline ${
              room === key ? "bg-black text-white" : "bg-white text-black"
            }`}
          >
            {CategoryMap[key]}
          </a>
        </Link>
      ))}
    </nav>
  );
}
