import { strict as assert } from "assert";
import { primaryChannels, shareTargets } from "../src/shareTargets";
import { marketKeys } from "../src/world";
import { shareIcons } from "../src/components/world/shareIcons";

assert.deepEqual(Object.keys(primaryChannels).sort(), [...marketKeys].sort());
for (const market of marketKeys) {
  const channels = primaryChannels[market];
  assert.equal(channels.length, 4, market);
  assert.equal(new Set(channels).size, 4, market);
  for (const channel of channels) assert(shareIcons[channel].path, channel);
}
assert.equal(primaryChannels.cn[0], "wechat");
assert.equal(primaryChannels.jp[0], "line");
assert.equal(primaryChannels.us[0], "facebook");
assert.equal(primaryChannels.gb[0], "whatsapp");
assert.equal(primaryChannels.de[0], "whatsapp");
assert.equal(primaryChannels.au[0], "facebook");

const title = "书桌 & 灯 · ¥50 + 10%";
const image = "https://furniradar.com/social/ideas-zh-CN.jpg";
for (const link of [
  "https://furniradar.com/ideas/cn/desk#plan:budget=50&picks=-70590764%2C50497502",
  "https://furniradar.com/en/room-studio?market=us&intent=work&set=11111111.22222222",
  "https://furniradar.com/ja/product/80576319?market=jp",
]) {
  const targets = shareTargets(link, title, image);
  for (const [name, href] of Object.entries(targets)) {
    const { protocol, hash, searchParams } = new URL(href);
    assert.equal(protocol, "https:");
    assert.equal(hash, "");
    if (name === "whatsapp" || name === "line") {
      assert.equal(searchParams.get("text"), title + "\n" + link);
    } else {
      assert.equal(searchParams.get(name === "facebook" ? "u" : "url"), link);
    }
    if (name === "weibo" || name === "pinterest") {
      assert.equal(searchParams.get(name === "weibo" ? "pic" : "media"), image);
    }
    if (name === "x" || name === "telegram") {
      assert.equal(searchParams.get("text"), title);
    }
    if (name === "reddit" || name === "qq") {
      assert.equal(searchParams.get("title"), title);
    }
    if (name === "qq") assert.equal(searchParams.get("pics"), image);
  }
}
