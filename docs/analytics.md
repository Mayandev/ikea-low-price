# FurniRadar 流量与选购路径

## 日常验收

自己测试网页前，在需要排除的浏览器里打开 [暂停本机统计](https://furniradar.com/?analytics=off)。顶部显示暂停提示。首次加载就会跳过 Google 标签，选择「恢复统计」后页面重载。设置保存在本机当前站点，清除网站数据、更换设备或使用隐私窗口后需要重新设置。存储被禁用时，仅保证本次页面加载不发统计。此设置不改动历史报表。

正式构建仅在主域名加载 GA4。预览、开发环境和声明 WebDriver 的自动化浏览器跳过初始化。每次构建用 `scripts/checkAnalytics.js` 在离线环境执行生成的页面脚本，核对域名、暂停状态、活动来源、站内跳转、过滤参数与价格币种，不向 Google 发送访问。

## 从哪里来

- 对外推广链接可用 `https://furniradar.com/ideas/cn/desk?utm_source=wechat&utm_medium=social&utm_campaign=desk_01`。请勿在站内链接添加推广参数，以免覆盖原始来源。
- 首次加载时读取成对出现的 `utm_source` 与 `utm_medium`，可附加 `utm_campaign`。各字段仅接受英文字母开头、最长 40 位的字母数字、下划线或短横线，来源和媒介转为小写。仅使用公开活动代号，禁止写入任何用户标识。
- 应用主动发送的事件网址和来源网址去掉全部查询参数与片段。输入的搜索词、预算、目标价、完整清单及自选组合均不作为事件参数。单件行为会传商品货号及公开报价。
- 在 GA4「流量获取情况」报告按主机名拆分。新站看 `furniradar.com`，历史 Netlify 流量单列。Direct 也可能包含缺失来源的微信或其他应用访问，不能当作书签用户或搜索流量。

## 看哪些事件

| 想回答的问题 | 事件 | 观察方式 |
| --- | --- | --- |
| 哪些入口让用户找到商品？ | `page_view`、`catalog_search`、`select_category`、`select_sort`、`expand_series`、`select_item` | 按页面组、语言、地区和入口分组。搜索停顿 750 毫秒后上报结果数，结果为零的次数单独统计。 |
| 用户如何挑选和搭配家具？ | `furniture_filter`、`select_item`、`plan_with_item` | 按市场和房间查看筛选后的商品点击，再看从商品页开始搭配的人数。筛选事件不含预算、房间尺寸或搜索词。 |
| 用户会用尺寸筛选吗？ | `open_fit`、`apply_fit` | 统计列表打开次数和从列表或详情页应用筛选的次数。只记录市场、入口和已填维度数量，不上报具体尺寸。 |
| 看完价格后去了哪里？ | `view_item`、`compare_prices`、`select_price_market`、`ikea_offer_click` | 对同一货号查看详情后跳转官网的人数除以详情访问人数。中国指南直接跳转单独统计。价格和币种为当地报价，不能视作订单收入。 |
| 价格历史有人用吗？ | `select_history_range`、`open_price_log` | 区间切换只在连续报价超过 30 天时可用，按有效覆盖范围解释数据。 |
| 价格提醒值得做邮件版吗？ | `add_to_wishlist`、`set_price_alert`、`open_price_alert`、`remove_price_alert`、`reset_price_watch`、`remove_from_wishlist` | 设定和修改都会触发设置事件。统计用户数，观察跨会话回访与官网跳转。启用提醒时自动收藏只记一次，整套收藏只记 `save_idea`。 |
| 专题和替代推荐有帮助吗？ | `edit_idea`、`save_idea`、`copy_idea`、`open_comparison_item`、`view_alternative` | 观察同一会话从编辑到保存，或查看替代方案后到官网跳转。 |

## Google 侧设置

2026-12-29 已核实 IKEA Low Price 数据流使用 `https://furniradar.com`，沿用原测量 ID。已关闭增强型衡量里的「根据浏览器历史记录事件判断的页面更改」和「网站搜索」。应用关闭自动首屏浏览并自行按路径去重。筛选、展开和切换同一商品的地区不增加应用发出的页面浏览。GA4 默认出站点击仍然启用，评估宜家官网跳转时仅统计 `ikea_offer_click`，不要与自动的 `click` 相加。

已在 GA4「自定义设置」注册下列事件范围的维度。新维度从注册后开始积累，需等待报表处理。

| GA4 显示名称 | 事件参数 | 含义 |
| --- | --- | --- |
| IKEA Market | `market` | 用户选择的商品市场或报价地区，可能与访客 IP 所在国家不同。 |
| Site Language | `site_language` | 用户正在使用的网站语言。 |
| Offer Placement | `placement` | 官网跳转入口。主报价为 `primary`，展开的其他地区为 `comparison`，中国指南为 `guide` 或 `guide_alternative`。 |

商品分析优先用 GA4 的内置商品维度。只在确认真实访问到达该数据流后评估转化。代码测试不能验证 Google 后台的数据接收。
