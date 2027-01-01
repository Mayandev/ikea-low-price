import images from "../data/card-photos.json";

const photos = new Set(images);
export function thumbnailFor(image: string, id: string) {
  if (image.startsWith("/featured/")) return "/thumb/featured/" + id + ".webp";
  const key = image
    .match(/__(\d+_pe\d+_s\d+)\.jpg(?:\?|$)/i)?.[1]
    .toLowerCase();
  if (key && photos.has(key)) return "/thumb/photos/" + key + ".webp";
}
