import type locales from "../data/locales.json";
import { siteUrl } from "./const";

type Language = keyof typeof locales;
const roomCards: Record<string, string> = {
  "living-room": "living",
  "dining-room": "dining",
  "home-office": "work",
  bedroom: "bedroom",
  hallway: "storage",
};

// Use a permanent, first-party JPEG for each kind of destination. Product
// photos without a studio rendering keep their own original aspect ratio.
export function socialCard(path: string, language: Language) {
  const [, section, market, room] = path.split("/");
  const scene =
    section === "room-studio"
      ? "studio"
      : section === "ikea-ar"
      ? "ar"
      : section === "furniture"
      ? room || "furniture"
      : section === "rooms"
      ? roomCards[market] || "ideas"
      : section === "budget" || section === "ideas"
      ? "ideas"
      : ["rankings", "alternatives", "category", "compare", "saved"].includes(
          section
        )
      ? "picks"
      : "home";
  return siteUrl + "/social/" + scene + "-" + language + ".jpg";
}

export function socialPhoto(photo: string) {
  if (photo.startsWith("/")) return siteUrl + photo;
  // The collection grid uses thumbnails. Request a larger product photo
  // only for link previews. Do not resize images in the product gallery.
  return photo.replace(/\?f=x{1,2}s$/, "?f=m");
}
