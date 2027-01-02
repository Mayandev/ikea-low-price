import type { Market } from "./world";

export type ShareChannel =
  | keyof ReturnType<typeof shareTargets>
  | "wechat"
  | "xiaohongshu"
  | "instagram";

// The shopping market, independent of the language used to read the page.
export const primaryChannels: Record<Market, readonly ShareChannel[]> = {
  cn: ["wechat", "xiaohongshu", "weibo", "qq"],
  us: ["facebook", "pinterest", "reddit", "x"],
  gb: ["whatsapp", "facebook", "reddit", "x"],
  jp: ["line", "x", "instagram", "pinterest"],
  de: ["whatsapp", "facebook", "instagram", "pinterest"],
  au: ["facebook", "whatsapp", "pinterest", "reddit"],
};

// Encode the entire public URL once, including a shared plan's #plan: fragment.
// No vendor scripts or requests are needed to open the dialog.
export function shareTargets(link: string, title: string, image: string) {
  const url = encodeURIComponent(link);
  const text = encodeURIComponent(title);
  const message = encodeURIComponent(title + "\n" + link);
  const media = encodeURIComponent(image);
  return {
    weibo: `https://service.weibo.com/share/share.php?url=${url}&title=${text}&pic=${media}`,
    qq: `https://connect.qq.com/widget/shareqq/index.html?url=${url}&title=${text}&pics=${media}`,
    reddit: `https://www.reddit.com/submit?url=${url}&title=${text}`,
    whatsapp: `https://wa.me/?text=${message}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
    x: `https://x.com/intent/tweet?text=${text}&url=${url}`,
    telegram: `https://t.me/share/url?url=${url}&text=${text}`,
    pinterest: `https://www.pinterest.com/pin/create/button/?url=${url}&media=${media}&description=${text}`,
    line: `https://line.me/R/share?text=${message}`,
  };
}
