# FurniRadar 部署与回滚

生产网站使用 Cloudflare Workers Static Assets。Next.js 只在构建时运行。浏览器端搜索、收藏、语言切换和比价依赖静态文件。站内人气由 Worker 的 `/api/popular/{market}` 和 SQLite Durable Objects 提供，详见[热门榜说明](popularity.md)。示例 API `/api/hello` 不发布。新增 SSR、ISR 或图片优化接口需要重新评估运行环境。

## GitHub 自动发布

在已有 Worker `furniradar` 的 Settings → Builds 中连接 GitHub 仓库 `Mayandev/ikea-low-price`。只授权这个仓库，使用 Cloudflare 托管的构建令牌，关闭非生产分支构建。[展示数据](daily-prices.md)的只读凭据放在 Build 的 Secrets 中，仅在构建阶段使用。

| 设置 | 值 |
| --- | --- |
| Production branch | `main` |
| Root directory | 仓库根目录 `/` |
| Build command | `yarn run build` |
| Deploy command | `npx wrangler deploy` |
| Node.js | 24，根目录 `package.json` 固定 Yarn Classic 1.22.22 |
| Watch paths | `*`（包含根目录的源码和展示版本清单） |

在 Workers Builds 中，`WORKERS_CI=1` 会让根目录构建命令检查全球和中国价格，执行 Next.js 静态构建、SEO 校验和打包。生产构建只接受 `main`，并将 `WORKERS_CI_COMMIT_SHA` 用作 Next.js 构建 ID。根目录的 `wrangler.jsonc` 指定了要发布的 `cloudflare/dist` 和主域名，不依赖 Wrangler 自动识别 Next.js 框架。

Cloudflare 的 GitHub 检查成功后，`Verify FurniRadar deployment` 工作流核对当前 `main` 提交与线上页面版本、商品数据、SEO、静态资源以及 www 和旧站跳转。也可在 Actions 手动运行，或在本地最新的 main 上运行 `EXPECTED_BUILD_ID=$(git rev-parse HEAD) node scripts/checkLive.js --release --www --netlify`。边缘节点更新期间最多重试约两分钟。检查失败不会自动回滚，需要回滚时在 Deployments 选择上一个通过检查的版本，并在 Git 中修复后再推送。

## 手动发布

使用 Node.js 24 和 Yarn Classic 构建，再用 Wrangler 部署。CLI 与项目依赖分开安装。部署账户须拥有 Workers 编辑、路由和区域读取权限。只选择拥有 `furniradar.com` 的账户。保持 CLI 登录信息和令牌在仓库之外。

```sh
# Node.js 24
yarn install --frozen-lockfile
yarn check:global
yarn check:planner
yarn build:cf

# Node 24，在根目录检查并发布主站及站内人气接口
node --test cloudflare/popular.test.js
npx wrangler deploy --dry-run
npx wrangler deploy

# 如需更新 www 跳转
cd cloudflare/www
npx --yes cf@1.4.0 deploy ./redirects
cd ../..
yarn check:live --www
```

`scripts/cloudflare.js` 打包公开资源、预渲染 HTML 和非商品页的路由 JSON。商品页由 Worker 从相同版本和语言的 HTML 提取页面属性供站内导航使用。构建时逐页核对 Next 生成的 JSON，避免重复上传每个货号的四份路由文件。主站使用 Workers Custom Domains 自动管理根域名 DNS 和证书。`furniradar-www` 单独负责将 www 永久跳转至根域名。保留 Google 的 TXT 验证记录，不要给这些主机名添加 Netlify CNAME。

Netlify 的 `ikea-lp` 只发布 `legacy-netlify/` 中的跳转文件，根目录的 `netlify.toml` 让后续 Netlify 构建继续使用这个目录。主站验证通过后，用 `yarn check:live --www --netlify` 验证两组跳转。紧急回滚可在 Netlify 中重新发布迁移前的版本，浏览器仍可能缓存永久重定向。至少保留旧域名重定向一年。收藏存于浏览器本地，不会跨域自动迁移。

展示文件发布并校验后，`main` 上的 `data/release.json` 更新会触发自动构建。无需重新发布 www 和旧站，除非跳转规则有变。测试结束后在 Cloudflare 的 `furniradar-staging` 设置中关闭 workers.dev 测试地址，避免搜索引擎抓取多份相同内容。

## 搜索与统计

见[GA4 事件说明](analytics.md)。测试前打开[暂停本机统计](https://furniradar.com/?analytics=off)，完成后可在页面顶部恢复。

1. 在 [Search Console](https://search.google.com/search-console) 添加网域资源 `furniradar.com`，把 Google 提供的验证 TXT 加到 Cloudflare 根域，验证成功后保留记录并提交 `https://furniradar.com/sitemap.xml`。只有网址前缀资源才可改用 `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` 设置 HTML 验证码。保留旧站资源，符合条件时提交地址变更，观察点击、展示、索引覆盖和抓取错误。参见 [Google 迁移指南](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)。
2. 在 [GA4](https://analytics.google.com/) 中沿用旧站数据流 `G-608XD1X6ET`，网站网址已更新为 `https://furniradar.com`。该公开测量 ID 由 `yarn build:cf` 的生产配置提供。应用手动记录页面切换，数据流增强型衡量中已关闭基于浏览器历史记录的页面变更和自动站内搜索，以免重复计数或采集查询参数。上线前按目标地区确认统计同意设置。
3. 使用 GA4 实时报告核对 `page_view`、`catalog_search`（结果数）、`view_item`、`add_to_wishlist` 和 `ikea_offer_click`（市场、货号、原价和币种）。在 GA4 管理中关联 Search Console，便于对照搜索入口和站内行为。
