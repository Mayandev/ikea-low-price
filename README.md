# FurniRadar

[FurniRadar](https://furniradar.com) · [旧版 Netlify 项目](https://app.netlify.com/sites/ikea-lp/deploys)

![social privew image](./public/social-preview.png)

按地区浏览中国大陆、日本、美国、英国、德国、澳大利亚的宜家低价商品，搜索系列和货号，查看价格走势和跨国报价。浏览器本地保存所选地区和收藏。中国大陆房间指南及历史商品保留在 `/cn` 和 `/rooms/*`。

[查看八周产品规划和评估指标](./ROADMAP.md) · [每日采价与异常处理](./docs/daily-prices.md) · [GA4 事件和内部访问排除](./docs/analytics.md)

## 开发与验证

沿用仓库的 Node 14 和 Yarn Classic 构建环境。全球版读取已提交的快照，开发和构建不需要实时访问宜家或汇率服务。

```sh
yarn install --frozen-lockfile
yarn dev
```

停止开发服务后运行生产检查。

```sh
yarn type-check --incremental false
yarn lint
yarn check:global
yarn check:planner
yarn build
yarn check:seo
yarn start
```

- `/`、`/jp`、`/us`、`/gb`、`/de`、`/au` 支持搜索、分类和价格排序。首页按界面语言预渲染一个市场，浏览器优先读取明确的市场链接、已保存的选择，再参考浏览器语言中的地区。选择中国大陆可用 `/?market=cn`。商品卡只显示当地售价。
- 预算按当前地区的单件或整包标价筛选，包含上限，换地区时清空金额。每个地区从 `data/budgets.json` 读取四个档位，再为收纳和家具各生成一个专题，例如 `/budget/cn/up-to-10` 和 `/budget/cn/storage-up-to-50`。四种语言的预算页均预渲染并加入站点地图。
- 场景专题（如 `/ideas/cn/desk`）按 `data/ideas.json` 中的货号和当地报价计算各买一份的合计。缺价或超预算时移除标题中的预算承诺并给出提示。每个地区的三套方案都有四个语言版本。
- 可在专题里勾选、换款、调整总预算。可选货号由 `data/idea-swaps.json` 指定，再过滤当地无报价的款。链接参数 `budget` 和 `picks` 只还原当前搭配。每个位置仅接受该用途的候选货号，前缀 `-` 表示已跳过。恢复时重新计算价格。
- `/alternatives/{market}` 展示同地区、同类型、同计价包装且标价更低的商品。匹配规则见 `scripts/alternatives.js`，单位价计算见 `src/unitPrice.ts`。用户可筛选同系列或可比单位价。个人筛选和搭配链接使用基础页面的规范网址。
- 收藏清单可以单独设置各地的预算上限。专题按每款一份计算，清单按实际数量和已有收藏计价。
- 近期新增（如 `/?market=cn&order=recent`）按当地最新快照往前数 30 天，以首次收录该地区报价的日期为准。排除首批导入，重新收录和价格变化不会重置日期。
- 收藏清单 `/saved` 按所选地区的整件或整包价格计算，数量为 1–99，缺少当地报价的商品单独列出。搜索和分页不改变合计。收藏货号及数量只保存在当前浏览器，整套收藏保留已有数量。
- 自定义上限可通过 `/?market=cn&max=9.99` 等链接分享，日元只支持整数。任意筛选组合不单独生成索引页。GA4 事件 `select_budget` 记录地区、币种和所选档位，自定义值统一标记为 `custom`。
- `?order=drops` 降价榜以该地区最新采价日为准，比较近 30 天内最早的连续可比报价和现价，按降幅百分比排序。缺采一天、包装或价格类型变化时重新计算。只有一次报价的商品不会上榜。
- `?order=tracked` 筛选有多次采价的商品。商品详情页按当地连续可比的实际采价日显示低、均、高价和最近一次降价。两天起展示曲线，超过 30 天可切换近 30/90 天。页面只加载最近 90 天与中国旧站存档，完整记录在 Git 中。
- 收藏时记录当地报价。可在详情页设定低于当前报价的目标价，下次在此浏览器打开收藏清单时查看已降价或达标的商品。断档、包装或报价条件变化时暂停对比。清除收藏同时清除对应货号各地的提醒。目标价存于本机 `furniradar.price-watches.v1`，没有邮件或后台推送。
- `/compare` 仅展示至少两个市场收录的货号。`/product/{id}` 保留前导零和组合商品的 s 前缀。未收录的市场可能仍然销售相同商品。
- `/category/{department}` 通过普通链接列出该品类全部商品。`/saved` 不参与索引。站点地图和规范网址默认使用 https://furniradar.com 。
- `scripts/prepare.js` 在开发启动和构建前生成搜索索引、版本信息和站点地图。分类依据 `data/categories.json` 和 `scripts/chinaCategories.js` 的官网类型词典。精选货号列表在 `data/featured.json`。首屏、专题和装饰目录的部分图片按货号缓存在 `public/featured/`，其余图片来自各地宜家官网。
- 分类目录默认跟随购物地区，可用 `/category/decoration?market=all` 查看全部地区。目录按细分类和系列名分组，展开后保留每个货号、规格、包装和价格。其他地区的货号仍可通过底部折叠索引访问。系列分组只用于浏览，跨地区比价和历史价格仍使用原货号。

## 多语言和搜索

| 界面语言 | 首页 | 德国市场示例 | 参考货币 |
| --- | --- | --- | --- |
| 简体中文 | `/` | `/de` | 人民币 |
| English | `/en` | `/en/de` | 美元 |
| 日本語 | `/ja` | `/ja/de` | 日元 |
| Deutsch | `/de-DE` | `/de-DE/de` | 欧元 |

语言和市场独立。Next.js 预生成各语言的首页、市场、比价、分类和商品页。未启用按浏览器语言自动跳转。每页使用自身的 canonical，提供四种语言的双向 hreflang，x-default 指向原中文地址。中国大陆指南只提供中文版。四种语言的收藏页均为 noindex，收藏在同一浏览器、同一域名内共享。

语言配置在 `data/locales.json`，界面文案和分类翻译在 `src/i18n.ts` 和 `src/labels.ts`。商品名称、报价和规格来自各地官网，详情中保留原始规格以便核对。搜索支持译名、原始类型、系列名和货号。运行 `yarn check:seo` 检查生产构建中的语言标记、规范地址、站点地图、互链、结构化报价及收藏页索引规则。

旧站首页通过 301 指向 `https://furniradar.com/`。保留原首页标题 `IKEA Low Price Products | 宜家低价好物`，并在中英文首页和中国站首屏保留 `IKEA Low Price`。构建和线上检查会验证这三个页面的预渲染内容。

## FurniRadar 生产配置

生产网站使用 Cloudflare Workers Static Assets。Next.js 只在构建时运行。浏览器端搜索、收藏、语言切换和比价依赖静态文件。示例 API `/api/hello` 不发布。新增 SSR、ISR 或图片优化接口需要重新评估运行环境。

### GitHub 自动发布

在已有 Worker `furniradar` 的 Settings → Builds 中连接 GitHub 仓库 `Mayandev/ikea-low-price`。只授权这个仓库，使用 Cloudflare 托管的构建令牌，关闭非生产分支构建。不要把令牌写入仓库。

| 设置 | 值 |
| --- | --- |
| Production branch | `main` |
| Root directory | 仓库根目录 `/` |
| Build command | `yarn run build` |
| Deploy command | `npx wrangler deploy` |
| Node.js | 24，根目录 `package.json` 固定 Yarn Classic 1.22.22 |
| Watch paths | `*`（包含根目录的源码和商品快照） |

在 Workers Builds 中，`WORKERS_CI=1` 会让根目录构建命令检查全球和中国价格，执行 Next.js 静态构建、SEO 校验和打包。生产构建只接受 `main`，并将 `WORKERS_CI_COMMIT_SHA` 用作 Next.js 构建 ID。根目录的 `wrangler.jsonc` 指定了要发布的 `cloudflare/dist` 和主域名，不依赖 Wrangler 自动识别 Next.js 框架。

Cloudflare 的 GitHub 检查成功后，`Verify FurniRadar deployment` 工作流核对当前 `main` 提交与线上页面版本、商品数据、SEO、静态资源以及 www 和旧站跳转。也可在 Actions 手动运行，或在本地最新的 main 上运行 `EXPECTED_BUILD_ID=$(git rev-parse HEAD) node scripts/checkLive.js --release --www --netlify`。边缘节点更新期间最多重试约两分钟。检查失败不会自动回滚，需要回滚时在 Deployments 选择上一个通过检查的版本，并在 Git 中修复后再推送。

### 手动发布

也可以用项目的 Node 14 和 Yarn Classic 构建，再使用 Node 24 和 Cloudflare 官方 CLI 1.4.0 部署。CLI 与项目依赖分开安装。部署账户须拥有 Workers 编辑、路由和区域读取权限。只选择拥有 `furniradar.com` 的账户。保持 CLI 登录信息和令牌在仓库之外。

```sh
# Node 14
yarn install --frozen-lockfile
yarn check:global
yarn check:planner
yarn build:cf

# Node 24，首次发布先验证临时 workers.dev 站点
cd cloudflare
npx --yes cf@1.4.0 deploy ./dist --mode staging
# 将以下地址替换为 CLI 返回的测试站地址
cd ..
CHECK_ORIGIN=https://furniradar-staging.example.workers.dev yarn check:live

# 主站及 www 跳转
cd cloudflare
npx --yes cf@1.4.0 deploy ./dist
cd www
npx --yes cf@1.4.0 deploy ./redirects
cd ../..
yarn check:live --www
```

`scripts/cloudflare.js` 只打包公开文件、Next 静态资源、预渲染 HTML 及各语言对应的路由 JSON。主站使用 Workers Custom Domains 自动管理根域名 DNS 和证书。`furniradar-www` 单独负责将 www 永久跳转至根域名。保留 Google 的 TXT 验证记录，不要给这些主机名添加 Netlify CNAME。

Netlify 的 `ikea-lp` 只发布 `legacy-netlify/` 中的跳转文件，根目录的 `netlify.toml` 让后续 Netlify 构建继续使用这个目录。主站验证通过后，用 `yarn check:live --www --netlify` 验证两组跳转。旧站上线前的部署是 [6264a3b6c36a7f00087a40ae](https://app.netlify.com/sites/ikea-lp/deploys/6264a3b6c36a7f00087a40ae)。紧急回滚可在 Netlify 中重新发布该版本，浏览器仍可能缓存永久重定向。至少保留旧域名重定向一年。收藏存于浏览器本地，不会跨域自动迁移。

启用 Workers Builds 后，价格同步任务推送到 `main` 的快照也由 Cloudflare 构建。无需重新发布 www 和旧站，除非跳转规则有变。测试结束后在 Cloudflare 的 `furniradar-staging` 设置中关闭 workers.dev 测试地址，避免搜索引擎抓取多份相同内容。

### 搜索与统计

见[GA4 事件说明](./docs/analytics.md)。测试前打开[暂停本机统计](https://furniradar.com/?analytics=off)，完成后可在页面顶部恢复。

1. 在 [Search Console](https://search.google.com/search-console) 添加网域资源 `furniradar.com`，把 Google 提供的验证 TXT 加到 Cloudflare 根域，验证成功后保留记录并提交 `https://furniradar.com/sitemap.xml`。只有网址前缀资源才可改用 `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` 设置 HTML 验证码。保留旧站资源，符合条件时提交地址变更，观察点击、展示、索引覆盖和抓取错误。参见 [Google 迁移指南](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)。
2. 在 [GA4](https://analytics.google.com/) 中沿用旧站数据流 `G-608XD1X6ET`，网站网址已更新为 `https://furniradar.com`。该公开测量 ID 由 `yarn build:cf` 的生产配置提供。应用手动记录页面切换，数据流增强型衡量中已关闭基于浏览器历史记录的页面变更和自动站内搜索，以免重复计数或采集查询参数。上线前按目标地区确认统计同意设置。
3. 使用 GA4 实时报告核对 `page_view`、`catalog_search`（结果数）、`view_item`、`add_to_wishlist` 和 `ikea_offer_click`（市场、货号、原价和币种）。在 GA4 管理中关联 Search Console，便于对照搜索入口和站内行为。

## 更新宜家中国价格

中文导航的「中国指南」进入 `/cn`。原 Netlify 线上版本的 156 个货号和房间归属保存在 `data/cn-legacy.json`，源自 Git 提交 `4b780e6`（2022-04-24）。用「旧站商品」筛选原清单。指南搜索限定在当前房间。已核实的中国报价按完整货号并入六地索引。同系列不同货号不会合并，只有历史记录的货号不参与比价。

在已安装 curl 的环境运行 `yarn sync` 从宜家中国[低价优选](https://www.ikea.cn/cn/zh/landing-page/cn--zh--8b08af400ac511ec909ec36c6e99b004/)和旧站货号清单取并集，再读取商品详情页的主商品、人民币展示价格、单位、会员限制和优惠日期。新快照写入 `public/data.json`。未核实的商品保留原核对日期、单独列为历史价，无历史记录时跳过。专题为空、货号数量或有效报价骤降时拒绝覆盖。商品图片取自宜家中国，首屏部分缩略图保存在 `public/featured/cn`，按图片文件名匹配。

`yarn check:cn` 可离线检查旧货号、价格、房间和解析逻辑。工作流 `sync_data.yml` 每天 03:17 UTC 或手动运行，更新中国快照。每次同步同时提交价格快照、历史记录和站点地图，推送到 main 后由 Workers Builds 发布。

## 更新全球价格

`scripts/sync-global.js` 使用独立的 Node 22+、curl、Playwright 和 Chromium。它通过各市场公开的 `/cat/lowest-price/` 页面逐次点击加载更多。普通 HTTP 请求的 `?page=2` 可能仍返回首屏。下列命令在仓库根目录执行，安装工具到临时目录，不改变项目依赖。

```sh
tools=$(mktemp -d)
npm install --prefix "$tools" --no-save --no-package-lock playwright@1.62.1
"$tools/node_modules/.bin/playwright" install chromium
NODE_PATH="$tools/node_modules" node scripts/sync-global.js
node scripts/prepare.js
node scripts/checkGlobal.js
```

可通过 `CHROMIUM_PATH` 指定现有浏览器。若系统已提供 Playwright 和 Chromium，也可以直接用维护环境运行 `yarn sync:global`。更新后重启开发服务或重新构建。

数据存放在 `data/global.json`。只有五个市场全部采集成功并通过完整性、币种、货号和价格检查才会替换快照。任一市场的商品数较上次下降超过 30% 时，脚本会停止并提示核对来源。价格历史按市场和货号记录，每个 UTC 日期保留一次实际观察到的本币报价，无数据时不补值。

汇率来自[欧洲央行](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml)，使用各币种兑欧元的交叉汇率。折算价格只作参考，未统一包装、运费或额外税费。用户可在详情页查看当地规格和原始商品链接。本项目与 IKEA 无隶属关系。上线前请核对当地网站的使用条款与图片使用许可。

GitHub Actions 的 `sync_global.yml` 支持手动触发和每天 04:25 UTC 执行。工作流在默认分支生效后，需要仓库允许 Actions 写入目标分支。仅提交验证后的数据快照、站点地图和 robots.txt。原有 `yarn sync` 仍只更新中国大陆数据。

## Contact

- Open an [issue](https://github.com/Mayandev/ikea-low-price/issues) if you have any question about this app.
- DM me on [twitter](https://twitter.com/phillzou) is also welcome.

<a href='https://ko-fi.com/S6S16CGTC' target='_blank'><img height='36' style='border:0px;height:36px;' src='https://cdn.ko-fi.com/cdn/kofi5.png?v=3' border='0' alt='Buy Me a Coffee at ko-fi.com' /></a>



### 中国站货号与价格记录

- `data/cn-related.json` 是按系列及规格人工核对的关联表。旧货号未核实时才展示对应的在售款。不同货号不合并，规格差异单独说明，价格和跳转取自关联货号自己的官网详情页。
- `data/cn-history.json` 以中国货号为键，每项依次记录采集日期、人民币价格、报价类型、计价单位。首次回填使用 Git 中 2022-04-04 至 2023-07-16 的 `public/data.json` 旧快照，按提交日期和原始货号去重，取 CNY 展示价。2023 年之后的缺口不插值。
- 每日的中国站同步只为核实成功的货号写入历史。同日重新采集替换当天记录。详情页可展开最近 90 天及早期存档的采价明细。价格类型 FAM 代表会员价，PMP 代表活动价。
