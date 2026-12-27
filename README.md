# 哥大 GSAS × IEOR × Business 选课助手

正式站点：**https://antivergil.cc/**

页面地址使用不带 `.html` 或 `#/` 的干净路径：

- `/lobby/`：默认首页（旧 `/home/` 会自动跳转）
- `/about/`：关于页（长篇介绍）
- `/login/`：登录
- `/profile/`：学习档案、课表、Plaza 活动、计划与评分
- `/points/`：Plaza 积分与贡献记录
- `/points/add/`：单独购买 points
- `/membership/`：邮箱验证后自动激活 7 天 Supporter 会员
- `/browse/`：课程目录
- `/rankings/`：教师排行
- `/enrollment/`：选课分析
- `/planner/`：学业规划
- `/calendar/`：日历
- `/map/`：校园地图
- `/community/`：Community 与 Plaza 的统一入口
- `/plaza/`：校园讨论广场
- `/plaza/tag/<tag>/`：标签分类讨论页，例如 `/plaza/tag/Advising/`
- `/devlog/`：GitHub Pages 部署记录

本地运行 `node serve.mjs` 后可以直接访问上述路径，旧 `.html` 和 `#/...` 链接会自动跳转到新地址。

个人资料与学习档案按 LionMail 地址关联。本科生只会看到 4000 级及以下课程，研究生只会看到 4000 级及以上课程；学院、专业、兴趣和课程强度偏好会参与 Browse 的默认推荐排序。

一个面向前端静态托管 + 轻量后端 API 的哥大校园站，专注 GSAS、IEOR 与商学院课程：课程浏览、历史学期资料、课程推荐、学业规划与先修课建模、课表日历、校园地图、Community 私信和 Plaza 讨论。

## 部署

站点采用前后端分离部署：

- **GitHub Pages**：承载全部静态前端。推送到 `main` 后，`.github/workflows/pages.yml` 会运行 `node build-site.mjs` 并部署 `_site`；`CNAME` 将自定义域名固定为 `antivergil.cc`。
- **Netlify**：只承载 Functions 与数据库 API，例如 `https://antivergil-schedule.netlify.app/api/schedule`。前端资源不经过 Netlify。
- **纯前端改动**：提交信息以 `[skip netlify]` 开头，避免触发 Netlify；GitHub Pages 仍会正常部署。
- **API 或数据库改动**：仅在修改 `netlify/`、`package.json`、`package-lock.json` 或 `netlify.toml` 时触发 Netlify 生产部署。

### 本机 AI（Local AI）

The assistant uses the AI already on the user's computer, through `local-ai.mjs`:

- **Claude** and **Codex** run through their CLIs with the user's own sign-in, found automatically (PATH, npm, WinGet, the Codex app).
- **DeepSeek** is called directly with `DEEPSEEK_API_KEY` from the environment or `~/.dsh/.env`.
- `node serve.mjs` includes it. For antivergil.cc, the user runs `node local-ai.mjs --install` once (port 47821). It then starts at sign-in and the page connects by itself; `--uninstall` removes it.
- The CLIs run without shell, file, plugin or MCP access, because page content reaches the model. Only Antivergil pages on the same computer may call it.

The server still uses its own model to check and file PDFs that students share. Configure it in the Netlify project environment:

```text
ANTIVERGIL_AI_API_KEY=...
ANTIVERGIL_AI_PROVIDER=deepseek
ANTIVERGIL_AI_MODEL=deepseek-flash
ANTIVERGIL_AI_ENDPOINT=           # only for a custom OpenAI-compatible provider
```

`ANTIVERGIL_AI_API_KEY` must remain server-only. Never place it in `data/auth-config.js`, browser JavaScript, or a committed environment file.

每小时第 17 分钟由 `refresh-antivergil.yml` 刷新课程与选课数据，并在数据发生变化时重新部署 GitHub Pages。

### Points checkout

Points are sold through Stripe Checkout. The browser starts a server-created checkout session; points are credited only after a signed Stripe webhook confirms payment.

Configure the Netlify production environment:

```text
STRIPE_SECRET_KEY=...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_MEMBERSHIP_PRICE_ID=price_...
STRIPE_PORTAL_CONFIGURATION_ID=bpc_...
STRIPE_POINTS_PACKS=[{"id":"quick","label":"Quick","points":50,"amountCents":100,"currency":"usd"}]
```

Use a restricted Stripe API key with only the Checkout session creation permission
when possible, and store it as a Netlify secret. `STRIPE_POINTS_PACKS` is optional.
It overrides the built-in packages: $1 for 50 points, $5 for 300 points,
$10 for 800 points, and $20 per month for 2,000 membership points. Membership
uses Stripe Billing, renews monthly, and is managed through the Stripe Customer
Portal. The webhook endpoint is:

```text
https://antivergil-schedule.netlify.app/api/stripe-webhook
```

Subscribe that endpoint to `checkout.session.completed`,
`checkout.session.async_payment_succeeded`, `invoice.paid`,
`invoice.payment_failed`, `customer.subscription.updated`,
`customer.subscription.deleted`, and `charge.refunded`. Checkout remains
disabled when `STRIPE_SECRET_KEY` is unset.

### Seven-day Supporter campaign

The public campaign link is:

```text
https://antivergil.cc/membership/
```

It sends a single-use Magic Link through the existing Alibaba Mail SMTP
configuration. Opening the link verifies the email, creates the Antivergil
session, and activates one 7-day membership grant for that account. Campaign
links expire after 20 minutes and are rate-limited by email and requester IP.

The campaign grants 2,000 membership points together with seven days of access.
Membership points are consumed before permanent points and the unused balance is
cleared when the membership expires.

## 快速开始

需要 Node.js 18+。

```powershell
cd antivergil
node serve.mjs          # 默认 http://localhost:8000
```

浏览器打开 `http://localhost:8000` 即可。也可以直接用浏览器打开 `index.html`（核心浏览功能可用；历史学期实时拉取和地图底图需要联网，建议走本地服务）。

## 数据从哪来

- 哥大 Registrar 官方 Open Data Service（XML/JSON）：`https://academic.cuit.columbia.edu/opendataservice/doc/json`
- 本项目的默认数据源是社区镜像 `soid/columbia-catalog-data`，它每天从哥大 Directory of Classes 爬取，并富化了 Wikipedia、CULPA 评分等字段，且 `raw.githubusercontent.com` 支持 CORS，前端可按学期直接拉取。
- 想从源头爬取，可参考官方爬虫仓库：`github.com/soid/columbia-catalog-scraper`

## 功能

- 课程浏览：全英文界面，三列卡片；搜索 + 按范围（GSAS / IEOR / Business）、院系、年级、校区、授课方式、上课日筛选。默认 2027 Spring（3121 个班次），可一键切到 2026 Fall（3833 个班次）。
- 学期对比：同一门课在详情里并排对比 2026 Fall / 2027 Spring 的班次数、选课人数、学分、老师与首次上课时间。
- 历史学期：2015–2027 全部学期档案，按学期实时加载并浏览，可下载 JSON / CSV / 选课人数数据；支持自己输入学期（如 2028-Fall）添加并加载。
- 选课分析：每日选课/退课记录、当前选课人数、开学 → 第 1 周 → 第 2 周 → 最新的流失率分析（会自动排除已结课/分段课程）。
- 课程推荐：规则引擎，根据院系、年级、兴趣关键词、已修课程与先修课满足情况打分，附推荐理由；另有热门课程榜。
- 学业规划与建模：示例专业模板的毕业要求进度、8 学期计划搭建、先修课依赖图可视化。
- 课表日历：日/周/月/议程视图、事件创建编辑、拖拽改期、每日/周/月视图、节假日、事件搜索、时间冲突检测、导出 `.ics`。
- Google Calendar：通过 Google Identity Services 的 OAuth 令牌连接主日历，读取 Google 事件，并把本站新建或修改的事件同步到 Google Calendar。
- 校园模型：基于 OpenStreetMap 道路/草坪和 NYC 建筑轮廓生成的正交轴测线稿；包含主校区完整建筑、两座校门、Low Library、Butler、St. Paul's、Alma Mater 等细化地标，并支持鼠标轨道旋转、Shift 拖拽平移和滚轮缩放。
- Community：好友私信、群聊、好友申请、未读状态与最近会话排序；消息入口和 Plaza 共用一致侧栏，但保持独立页面路径。
- Plaza：可按多个标签发布与筛选讨论，支持每篇帖子关联最多两门课程、全文课程联想、独立标签路由、内联回复、分享定位、复制、点赞和作者/管理员删除。
- 个人主页：聚合课表、Plaza 发布与回复、计划课程和课程评分；课程行紧凑排列，长列表在模块内部滚动。
- 学业档案：记录已修课程、学期、学分与成绩，按 4.30 制加权估算 GPA；AI 可读取完整记录、当前课表和历次课表用于先修判断与规划。
- 跨学期课程索引：AI 默认检索 2015–2027 共 24 个学期的 16,542 门课程；先使用轻量索引匹配，再按需加载命中学期的完整 section、时间和限制数据。
- AI Skills：独立 `/skills/` 页面按课程、学业、课表、日历、Plaza、界面和联网能力列出全部工具，支持搜索与分类筛选。
- 外部联网：当站内数据不足或用户请求最新外部信息时，通过服务端公共搜索获取带链接的来源；用户提供的网页会直接抓取可读正文，并明确标记为外部信息。
- Plaza 历史检索：AI 可按课程代码、课程名和讨论内容搜索全部历史帖子与回复，用于课程口碑、工作量和学生反馈。
- 账号身份：可修改 Community / Plaza 显示名；首次修改免费，之后每次修改消耗 50 积分，并通过服务端积分流水记录。
- 积分与治理：Plaza 发帖和回复共用每日 5 分上限，课程 PDF 上传不受该上限影响；24 小时内第三次 AI 禁止内容判定会同时暂停上传与社区发布 72 小时，并停止当日新增积分。
- 课程检索：完整课程代码先做精确匹配；主题词通过中英文概念映射扩展，结果按代码、标题、主题相关性排序，并在卡片上显示匹配原因。
- 自定义头像：可调整头像水平与垂直位置，支持拖拽、方向键和滑杆校正；位置会随头像保存，并用于个人页、Community、Plaza 与 PNG 导出。

## Community / Plaza API

Community 与 Plaza 的账号、好友、会话、帖子、回复和积分数据由 Netlify Functions 提供，数据库迁移位于 `netlify/database/migrations/`。前端生产 API 默认指向：

```text
https://antivergil-schedule.netlify.app/api/schedule
```

管理员身份默认包含 `official:antivergil`，可通过 `ANTIVERGIL_PLAZA_ADMINS` 增加其他管理员。修改 API、数据库迁移或 Functions 后必须完成 Netlify 生产部署；只改页面样式或交互时不需要。

## 爬虫 / 刷新数据

```powershell
node crawler.mjs list                       # 列出可用学期
node crawler.mjs fetch 2027-Spring          # 拉取完整学期
node crawler.mjs fetch 2027-Spring --depts COMS,ECON --out data/my.json
node crawler.mjs bundle                     # 重新生成 GSAS/IEOR/Business 目录
node crawler.mjs bundle --all               # 生成全部院系的完整目录
node crawler.mjs bundle --depts COMS,QMSS   # 只保留指定院系
node crawler.mjs bundle --out data/courses-2026-Fall.json --from-local ../../work/2026-Fall.json --enroll-local ../../work/2026-Fall-enroll.json
node crawler.mjs semesters                  # 重新生成学期索引 data/semesters.{json,js}
```

爬虫脚本是单次 GET、带 User-Agent 的礼貌抓取，不会对哥大官网造成压力。

## 每小时课程 / 选课记录同步

```powershell
node sync-data.mjs
```

`serve.mjs` 启动后会立即同步一次，之后每 60 分钟重新执行
`sync-data.mjs`。同步会：

- 从社区镜像刷新课程目录和历史选课数据；
- 读取 Columbia Directory of Classes 的 66 个院系页面；
- 用官网当日人数覆盖本地最新值，并写入当天历史；
- 通过 `/api/data-status` 暴露数据日期、同步时间和错误状态；
- 保留上一份有效数据，单次抓取失败不会清空页面。

也可以手动执行 `node sync-data.mjs`。输出包括：

- `data/enrollment-history/2027-Spring.json`：完整历史（base + 每日变化）
- `data/enrollment-history/2027-Spring.js`：网站加载的轻量摘要
- `data/enrollment-history/2027-Spring-summary.csv`：每日汇总

默认同步间隔可以通过环境变量覆盖，例如：

```powershell
$env:DATA_SYNC_INTERVAL_MINUTES=60
node serve.mjs 8000
```

官网页面提供当日人数；社区镜像继续用于课程目录和历史序列。若某一门课没有公开数字人数，系统会保留上一份有效值，不会补零。

## 课程评价

- 课程详情通过本站 `/api/culpa-course` 服务端代理读取 CULPA 的公开课程页和最新学生评价，并缓存 6 小时。
- CULPA 内容是独立、匿名的学生评论，页面中会明确标注它不是哥伦比亚官方课程评价。
- RateMyProfessors 当前的 `robots.txt` 禁止普通爬虫访问，因此本站只提供带教授姓名预填的站外查询入口，不抓取或复制其评价正文。
- 哥大 CourseWorks 的官方课程评价需要 Columbia 登录，公开静态站点不会绕过权限获取。

## Google Calendar 连接

Google 不允许 `file://` 页面直接发起 OAuth，所以请通过本地服务打开：

```powershell
node serve.mjs 8000
```

然后在 Google Cloud Console 中：

1. 启用 **Google Calendar API**。
2. 配置 OAuth 同意屏幕。
3. 创建 **OAuth 2.0 Web application** Client ID。
4. 在 Authorized JavaScript origins 中加入 `http://localhost:8000`。
5. 打开日历页，点击 **Connect Google**，粘贴 Client ID 并完成 Google 授权。

所需权限范围为 `https://www.googleapis.com/auth/calendar.events`。访问令牌只保存在当前页面内存中，不会写入
localStorage；Client ID 属于公开标识，可保存在本地浏览器中。

## 说明与免责声明

- 课程数据来源于公开的哥大课程目录及其社区镜像，仅供个人选课参考。
- “专业模板”“毕业要求”为示例模型，**不是官方毕业要求**，请以各院系官方规定为准。
- 地图建筑坐标为近似值，仅用于示意。
- 校园模型的建筑轮廓来自 NYC building footprints，道路和绿地来自 OpenStreetMap；它是线稿化教学模型，不替代工程测绘或校园官方地图。
- 尊重数据源与哥大的使用条款，请勿用于商业用途或高频批量抓取。
