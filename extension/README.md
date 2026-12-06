# Vergil Extension（Chrome / Edge，Manifest V3）

Vergil（antivergil.cc）的轻量学术浏览助手：在任意网页上快速搜索课程、查看课程详情、维护选课计划（学分、时间冲突、今日课程）。
它不是网站的缩小版，也不嵌入网站（没有 iframe）。

- 当前版本：0.5.0（第一阶段 Foundation + 选课 MVP + Vergil 官网页面内信息 + 同步到 My Planner）
- 两个浏览器共用一套代码：`src/` → `dist/chrome`、`dist/edge`
- **零依赖**：不需要 `npm install`，只要 Node 18+（仓库里用的是 Codex 自带的 node.exe）

## 目录

```
extension/
  src/
    manifest.base.json        唯一的 manifest，构建时按浏览器微调
    background/service-worker.js   右键菜单、打开侧边栏、按需注入浮层、课程编号匹配
    content/overlay.js        页面浮层（只在用户点击时注入，closed Shadow DOM）
    popup/                    Popup（400px）
    sidepanel/                原生 Side Panel（280–600px 自适应）：Search / Plan / Advisor / Calendar / Account
    options/                  Settings：外观、学术、浏览器集成、隐私、账户
    shared/views.js           Popup 与 Side Panel 共用的视图
    lib/                      compat（浏览器兼容层）、schema（数据校验）、search、plan、store、courses、api、icons、format、dom
    styles/                   设计令牌 tokens.css + 组件 components.css
  scripts/build.mjs           构建 + 图标生成 + 静态安全检查
  scripts/preview.mjs         仅开发用：在普通标签里预览界面（注入 dev/shim.js）
  tests/                      node:test 单元测试
  docs/IMPLEMENTATION-PLAN.md 代码审查结论与实施计划
  docs/API-CONTRACT.md        需要后端补的接口契约
  dist/chrome, dist/edge      构建产物（可直接 Load unpacked）
```

## 本地开发

PowerShell（系统没有全局 node 时用完整路径）：

```powershell
$node = "C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1204-27-0_26.1204.27.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe"
& $node extension/scripts/build.mjs          # 构建 chrome + edge
& $node --test "extension/tests/*.test.mjs"  # 跑测试（含一次完整构建）
```

只看界面（不加载扩展）：`& $node extension/scripts/build.mjs chrome; & $node extension/scripts/preview.mjs 8020`，然后打开 `http://localhost:8020/popup/popup.html`、`/sidepanel/sidepanel.html`、`/options/options.html`。预览用 `dev/shim.js` 模拟 chrome.* API，只用于看布局，**不能代替**在真实浏览器里加载扩展。

## 安装测试（Load unpacked）

Chrome：
1. 打开 `chrome://extensions`，右上角打开「开发者模式」。
2. 点「加载已解压的扩展程序」，选择 `extension/dist/chrome`。
3. 把 Vergil 固定到工具栏。改代码后重新构建，再在扩展卡片上点刷新。

Edge：
1. 打开 `edge://extensions`，左侧打开「开发人员模式」。
2. 点「加载解压缩的扩展」，选择 `extension/dist/edge`。

手动测试清单：
- 点工具栏图标 → Popup：搜 `QMSS 5015`，第一条应是 `QMSS GR5015`，下面单独一组 “Related courses”。
- 打开课程 → `Add to Plan` → Popup 首页的计划摘要和学分变化；加一门同一时间段的课，侧边栏 Plan 里显示冲突。
- 选中网页上的文字 → 右键「Search Vergil for “…”」→ 侧边栏打开并搜索。
- 右键「Find course codes on this page」→ 右下角浮层列出页面里能在当前学期匹配到的课程。
- Settings：切换 Light / Dark / System；切换学期；清除本地数据。
- Account → Check：应显示「Schedule API rejected this extension's origin (HTTP 403 …)」，这是当前真实的后端状态。
- Vergil 官网：Settings → Browser integration → Columbia websites 点 Allow（「Follow Vergil pages」「Information on Vergil pages」「Floating window on Vergil」默认都开），然后刷新 vergil.columbia.edu。
  - 信息直接显示在页面上（0.4.0）：每门课名下面一行显示状态、座位（进度条 + 百分比）、近 7 天人数变化、CULPA 评分；展开后的 section 行显示座位 x/y、近 7 天变化、这位老师在这门课的 CULPA 评分；My Planner 每张卡片头部下面一行显示座位和近 7 天变化。鼠标在课程行上停一下，旁边弹出课程卡片：座位、近 7 天、CULPA、本学期人数曲线（只有选课历史覆盖了这门课所有 section 才画）、各老师 CULPA、历年开课次数；滚动时卡片跟着课程走，移开或按 Esc 关闭。
  - 同步到 My Planner（0.5.0）：在 antivergil.cc 上选的课会出现在 Vergil 里。
    - 读取：打开 antivergil.cc 并登录后，扩展读出你在网站上保存的选课（每学期每个 section 的 classId 和课程编号，来自网站自己存的 `antivergil-profile-v1:<账号>:schedules`），存在扩展本地。只读这一项，不读资料、成绩、笔记或登录令牌，也不发给任何服务器。账号只用来找到这一项，不离开那个页面。设置里「Use my plan from antivergil.cc」可关。
    - 同步：在显示 My Planner 的 Vergil 页面左下角出现一张小卡片「N courses from Antivergil not in My Planner」（网站的计划 + 扩展里的计划，减去 My Planner 已有的，按课程编号 + section 号对比）。点 Review 列出课程，可取消勾选；点 “Add N to My Planner” 后，扩展在这个标签里逐门打开 `/vergil/search?keyword=<Vergil 编号>&term=<学期>`（只会搜出这一门课），展开课程、找到对应 section，按 Vergil 自己的 “Add to Plan”，等按钮变成 “Remove from Plan” 才算成功；卡片显示进度和每门结果，可随时 Stop。只加 My Planner，不碰注册。设置里「Offer to add to My Planner」可关；点 × 后同一组课程不再提示。
  - 浮动窗口改为默认收起：页面右边缘只有一个 “Vergil” 小标签，点开才是完整的扩展窗口（搜索、课程详情、Plan、Calendar、Account）。拖标题栏移动，拖右下角改大小，点 “–” 收回；位置、大小、开关状态会记住。
  - 跟随：在 Vergil 上展开一门课，窗口自动打开这门课，Vergil 上打开的 section 排第一并标 “Open on Vergil”。Vergil 的学期和扩展学期不同时，提示并可一键切换。
  - 页面提示：Vergil 课程列表每门课旁边标 “Fits your schedule / N of M sections conflict / Conflicts with your schedule / In My Planner / In Antivergil plan / Not in Antivergil”；展开后的 section 行下面标冲突和 “+ Antivergil plan” 按钮（只加到 Antivergil 个人计划，不是 Vergil 的 planner，也不是注册）。My Planner 卡片之间有时间冲突时，卡片上标红。冲突同时对照 My Planner 和 Antivergil 计划。
  - My Planner：窗口里列出右侧 My Planner 的课程、时间和冲突，可以一键 “Copy to Antivergil plan”。
  - 趋势与评价（课程详情底部 “Trends & reviews”）：本学期选课人数曲线（全部 section 合计、近 7 天变化、各 section 人数）、历年开课次数与授课老师、CULPA 评分（课程平均、各老师平均）、老师档案（点 “Show instructor history” 后加载：历年人数、退课率、CULPA 评分）。
  - 工具栏图标：在 Vergil 标签上显示徽标 “ON”（蓝色）；My Planner 里有课时间冲突时显示红色数字（冲突的课数），鼠标悬停有说明。
  - My Planner 卡片的冲突标签单独占一行，不挤占课程名。
  - 侧边栏仍然可用，内容和浮动窗口相同。
- Account → Connect account：现在应显示「Integration blocked: the Vergil backend answered HTTP 404 …」；后端按契约上线后，会打开 antivergil.cc 的确认页并显示一次性代码。

## API 集成

| 用途 | 地址 | 状态 |
|---|---|---|
| 课程数据 | `https://antivergil.cc/data/courses-<term>.json`（GitHub Pages，ACAO `*`） | ✅ 已接入，真实数据，缓存在 `chrome.storage.local`，6 小时刷新 |
| 网站深链 | `https://antivergil.cc/#/search?q=<code>` | ✅ |
| 登录（扩展连接） | `POST /api/extension-auth?start` → 网站 `/extension-link/` 确认 → `?poll` | 🟡 前后端都已在仓库实现并测试，**未部署**；上线前需要设置 `EXTENSION_ORIGINS` 并部署（见 docs/API-CONTRACT.md）。线上目前仍返回 404，界面显示真实状态 |
| 选课计划同步 | `GET/PUT https://antivergil-schedule.netlify.app/api/schedule`（`{term, sections:[{classId, code}], revision}`，409 重试） | ⛔ 客户端已实现（`src/lib/api.js` `syncTerm`：首次合并本地与云端、之后按上次确认的快照重放增删、409 重试、401 自动退出）；加入/移除课程后自动同步，等待后端部署 |
| Advisor | `/api/ai` | ⛔ 需要登录 |
| Google Calendar | `/api/schedule?gcal` | ⛔ 需要登录；授权仍在网站完成 |
| 会员 / 积分 | `/api/schedule?card` / `?points` | ⛔ 需要登录；只由服务端判定 |

线上阻塞原因（2026-12-06 实测，仓库里的后端改动尚未部署）：
- `GET /api/schedule` 带 `Origin: chrome-extension://…` → `403 {"error":"Origin not allowed."}`；不带 Origin → `401`。
- `POST /api/email-auth` 带扩展 Origin → `403`。邮箱验证码请求还要求 reCAPTCHA hostname 为 `antivergil.cc`。
- `/api/extension-auth` → `404`（不存在）。

后端实现与上线步骤见 [docs/API-CONTRACT.md](docs/API-CONTRACT.md)：扩展来源白名单（`EXTENSION_ORIGINS`）+ 设备式「扩展连接」流程（start / lookup / approve / poll），网站确认页 `/extension-link/`。界面里所有相关位置都显示 “integration blocked”，没有任何 mock 数据冒充已完成。

## 权限与隐私

| 权限 | 用途 |
|---|---|
| `storage` | 设置、计划、收藏、最近浏览、课程数据缓存（全部只在本机） |
| `activeTab` | 用户点工具栏 / 右键菜单时，读取当前标签标题与地址、注入浮层 |
| `scripting` | 在用户要求时注入 `content/overlay.js`；授权哥大网站后，用 `registerContentScripts` 只在 `vergil.columbia.edu` 注册 `content/vergil-watch.js` |
| `web_accessible_resources` | 只有 `hud/hud.html`，只对 `https://vergil.columbia.edu/*` 开放，用来把浮动窗口嵌进 Vergil 页面（构建检查会拒绝任何其他文件或网站） |
| `sidePanel` | 原生侧边栏 |
| `contextMenus` | 「Search Vergil for …」「Find course codes on this page」「Open Vergil side panel」 |
| 主机：`https://antivergil.cc/*` | 读取公开课程数据 |
| 主机：`https://antivergil-schedule.netlify.app/*` | Vergil API（登录接通后用于同步） |
| 可选主机：`https://*.columbia.edu/*` | 用户在设置里主动授权后，侧边栏可直接显示哥大网页的标题上下文，并在 Vergil 官网上显示浮动窗口、页面提示、跟随展开的课程 |

- manifest 里没有常驻 content script。未授权哥大网站时不会自动读取任何网页。浮层只读取一次页面可见文字，只把「像课程编号的字符串」发给扩展自己的后台去匹配，不发给任何服务器。
- 授权且开启「Follow Vergil pages」后，`vergil-watch.js` 只在 `vergil.columbia.edu` 运行，只读取：课程编号（如 `COMS4111W`）、已展开 section 的 section 号和 call number、URL 里的学期参数，以及右侧 My Planner 每张卡片的课程编号和 section 号（用户要求读取，用于冲突检查）。不读取姓名、注册预约时间、老师、教室、注册状态等其他信息。结果只存在 `chrome.storage.session`（关闭浏览器即清空），不发给任何服务器。撤销权限或关掉开关会立即注销该脚本。
- 页面提示和浮动窗口的外框都在 Shadow DOM 里，不改动 Vergil 自己的文字和样式；点击提示不会触发 Vergil 的展开 / 选中。浮动窗口内容是扩展自己的页面（iframe），Vergil 页面无法读取其中内容。
- 趋势与评价数据来自 antivergil.cc 的公开文件（`data/enrollment-history/<term>.json`、`course-history-index.js`、`culpa-reviews.json`、`instructors.json`），按需下载、只存在内存里；`course-history-index.js` 按 JSON 解析，不执行。
- 不远程加载代码；CSP 为 `script-src 'self'`；构建脚本会检查 `eval`、`new Function`、字符串定时器、远程 import / script、`innerHTML`、疑似密钥，发现即构建失败。
- 扩展里没有任何密钥。将来唯一的凭证是用户自己的 bearer token（由扩展连接流程签发）。
- 会员权益只由服务端验证，扩展不在本地解锁任何功能。
- 选课计划是个人清单，文案一律是 “Add to Plan”，界面明确写着不代表注册。

## 设计系统

- 颜色：浅色 `#F8F9FB / #FFFFFF / #F0F2F5 / #17191C / #717780 / #E3E6EA`，强调色 `#6588B5`；深色 `#15171A / #1C1F24 / #252930 / #F1F3F5 / #959BA5 / #30353D`，强调色 `#89A9D1`。
- 字体：Inter → 系统无衬线；课程编号和数字用 Geist Mono → 系统等宽字体（tabular-nums）。
- 间距 4/8px，圆角 6/8/10px，图标为内联的 Lucide 路径（ISC 许可）。
- Light / Dark / System 三种主题；没有纸张纹理、邮票锯齿、玻璃拟态、大面积渐变或 emoji。
- Vergil 页面上的标签、课程卡片和浮动窗口（0.4.0 起）：浅色、安静的现代应用风格——白底或浅色底、细灰边、圆角胶囊标签、系统字体、轻阴影；颜色只用来表达意思（绿色 = 不冲突 / 有余位，琥珀色 = 部分冲突 / 85% 以上满，红色 = 冲突 / 满）。不再使用 0.3.x 的深色发光 HUD 皮肤。

## 测试结果

`node --test "extension/tests/*.test.mjs"`：59 个测试全部通过（2026-12-06）。覆盖：
- 同步到 My Planner（`src/lib/planner-sync.js`）：编号互转（`COMS W4111 ↔ COMS4111W`、`QMSS GR5015 ↔ QMSS5015GR`、`COMS BC3168 ↔ COMS3168BC`）、学期参数（`2026-Spring → 20261`）、从 classId 取 section 号（真实 2026-Spring 目录里 99% 以上的 classId 带 section 号）、网站计划清洗（只留哥大学期和合法条目、去重）、只提示 My Planner 没有的 section 且不重复。
- 页面内信息（`src/lib/intel.js`）：座位来自目录、近 7 天变化与曲线来自选课历史、CULPA 课程平均与“这位老师”的评分（忽略中间名缩写）、历年开课次数；选课历史只覆盖部分 section 时不画课程曲线（2026-Spring 的历史文件就是这样，否则 COMS W4771 会显示 9/99 而目录是 195/319）；没有的数据保持为空；曲线点数压缩但保留最后一个值。
- Vergil 页面提示与 My Planner：报告清洗（My Planner 只留编号和 section 号，section 号支持 `001` / `AU1`）、My Planner 按编号 + section 号匹配目录、冲突同时对照 My Planner 与 Antivergil 计划、自己不和自己冲突、学期不一致时不出提示。
- 趋势与评价：选课人数逐日累加与前值延续、近 7 天变化、未知 call number 不补零、课程历史按位解析且不执行脚本、CULPA 平均只算给了分的评价、老师档案未知数字保持未知、老师姓名匹配（忽略中间名缩写）；并对仓库里的真实数据文件做了格式检查。
- Vergil 官网跟随：编号转换（`COMS4111W → COMS W4111`、`QMSS5015GR → QMSS GR5015`）、学期参数（`20261 → 2026-Spring`）、只认 `https://vergil.columbia.edu`、页面报告清洗（只留编号 / section / call number，最多 50 个）、目录匹配与 call number 兜底、目录里没有的课保持 missing、section 与计划的冲突判断。
- 后端扩展连接（`netlify/functions/lib/extension-link.mjs`，内存存储，未连真实 Postgres）：来源限制、站点会话校验、完整流程、一次性 token、同一代码不能批准两次、取消、过期、错误输入；以及扩展客户端直连后端处理函数的端到端登录。
- 扩展连接与同步（假 fetch + 内存存储）：后端缺失时报告阻塞、start → pending → 批准保存会话、拒绝非 antivergil.cc 的确认地址、无会话不发请求、首次同步合并、409 重试、401 清除会话、本地删除重放到云端。
- 搜索：查询解析、`QMSS 5015 → QMSS GR5015` 置顶（模拟数据 + 真实 2027-Spring 数据）、前缀缩小精确匹配、相关课程分区、按标题 / 讲师 / 系别搜索、页面文本提取课程编号。
- 计划：添加 / 去重 / 移除、100 条上限（与服务端一致）、学分（未知学分单独计数）、冲突规则（与网站一致，相邻不算冲突）、今日课程（1=周一…7=周日）、缺失课程保留并标注、同步合并算法。
- 数据校验：缺失或异常字段变成 Unknown，不猜测。
- 构建：两个浏览器都生成、权限集合精确等于最小集合、没有常驻 content script、图标尺寸正确。

浏览器界面检查（dev 预览，非真实扩展环境）：Popup 400px、Side Panel 300/360/400px、Settings 720px，浅色与深色，无横向溢出、无控制台错误。

Vergil 官网检查（2026-12-06，用户已登录的 vergil.columbia.edu，在我自己新开的标签里，只读，没有提交任何表单）：
- 识别出学期 `20261`、页面上 10 门课、展开 section 的 call no.，以及 My Planner 的 6 门课（编号 + section 号）；6 门全部匹配 2026-Spring 目录，时间与 Vergil 卡片一致（如 QMSS GR5015 Wed 6:10–8:00pm）。
- 把真实提示数据画到真实页面上：10 门课和 1 个 section 行都出现提示，页面只发了一次报告（没有重绘循环）。例如 COMS W3134 两个 section 都和 My Planner 冲突 → “Conflicts with your schedule”；CSOR / BMCS 不在目录 → “Not in Antivergil”。section 行提示原本放在 Section 列会压到 Title 列，已改到 Day/Time 列下方。
- 浮动窗口在 dev 预览里检查：默认 380×650 位于右侧、大小稳定（修了一个边框导致越来越宽的问题）、拖动后位置保存、收起成右边缘标签、恢复回原位置。HUD 里的跟随、高亮、冲突、My Planner 列表、趋势与评价都用真实 antivergil.cc 数据看过（COMS W4111：24/24 学期开课，CULPA 3.6/5 共 54 条，Donald F Ferguson 21 个学期的记录）。
- 0.4.0 页面内信息（2026-12-06，同样只读）：在 node 里用仓库的真实 2026-Spring 目录、选课历史、CULPA、开课历史算出这一页的数据，再画到真实 Vergil 页面上。课程名下面一行显示状态 + 座位 + CULPA（如 COMS W3134：冲突、75%、CULPA 3.2 (95)），My Planner 卡片标题不再被挤（标签移到卡片头部下面一行）；鼠标停在 COMS W4111 上弹出卡片：97%（121/125，琥珀色）、CULPA 3.6 · 54、Donald Ferguson 3.3 · 3 等、24/24 学期开课。最初把数字放在课程行右侧窄列里会竖着堆叠，已改到课程名下方。
- 0.5.0 同步到 My Planner（2026-12-06，用户同意测试一门）：在真实 Vergil 上用源代码里的同步逻辑（后台消息用页面内替身）跑了一遍：卡片显示 “1 course from Antivergil not in My Planner” → Review → “Add 1 to My Planner” → 自动展开 COMS4111W、找到 section 002、按下 Vergil 的 “Add to Plan” → 按钮变成 “Remove from Plan”、My Planner 从 6 门变 7 门、卡片显示 “Added 1 to My Planner”。随后立刻按 “Remove from Plan” 移除，My Planner 恢复原来 6 门。之前也手动按过一次同一按钮确认流程（无确认框）。按 Vergil 编号搜索只返回这一门课。
- antivergil.cc 读取没能用真实数据测：内置浏览器里没登录 antivergil.cc（我不代为登录）。读取格式来自网站源码 `profile-store.js`。
- 没有在真实扩展环境里端到端跑过（iframe 嵌入、权限、消息、跨页面继续同步都需要在 Edge / Chrome 里实际加载一次）。

## 已知问题

- 没有在真实 Chrome / Edge 里以 Load unpacked 方式跑过（本环境无法加载未打包扩展），需要人工按上面的清单测一遍。
- 字体没有打包 Inter / Geist Mono 文件，回退到系统字体（打包字体需要下载字体文件，未经同意不下载）。
- 周视图里冲突课程并排显示，窄面板下课程编号会被截断（悬停可看全名）。
- 课程数据只缓存一个学期；离线时可用旧缓存，并显示 “Showing saved course data”。
- 学期列表在构建时从仓库 `data/courses-<term>.json` 生成（最新 6 个）；新学期数据上线后需要重新构建扩展。
- 浮层里点课程时，如果浏览器不认可这次点击为用户手势，侧边栏不会自动打开，浮层会提示点击工具栏图标。
- 未打包扩展的 ID 每台机器不同，后端白名单需要用正式商店 ID，或在 manifest 加 `key` 固定开发 ID。
- Vergil 官网跟随依赖它当前的页面结构（Angular Material 的 `mat-expansion-panel.panel-course`、`.identifier`、`.cdk-column-class_no`）；哥大改版后需要更新 `content/vergil-watch.js`。没在真实扩展里端到端跑过。
- 跟随 Vergil 时，在窗口里打开别的课程后，Vergil 上再展开新课会把窗口切过去；搜索框里有内容时不切换。
- 2026-Spring 的选课历史只覆盖约 2400 / 3661 个 section（COMS 大多没有），这些课显示 “No enrollment history”；2027-Spring 完整。
- CULPA 缓存只有 2027-Spring 的 129 门课（53 门有评价），老师档案里有 CULPA 评分的只有 59 位；没有的显示 “No CULPA rating”，不估算。
- 老师档案文件约 14 MB，所以要点按钮才下载，每次打开窗口后第一次点要等几秒。
- 浮动窗口用 `web_accessible_resources` 嵌入，Vergil 页面可以借此知道装了这个扩展（看不到内容）。
- 页面提示和 My Planner 读取依赖 Vergil 当前的页面结构（`mat-card.planner-class-card`、`.cdk-column-meeting_details` 等）。
- Antivergil 目录不包含 Vergil 上所有科目（如 CSOR、BMCS），这些课只显示“不在目录里”，没有时间与冲突信息。

## 后续清单

1. 上线：确定扩展 ID → 在 Netlify 设置 `EXTENSION_ORIGINS` → 部署后端（运行迁移）和网站（`/extension-link/`）→ 用真实账号端到端测一次。SQL 部分没有在真实 Postgres 上跑过。
2. 扩展：连接流程和计划同步客户端已完成，后端上线后用真实账号端到端验证；之后加会话列表与撤销。
3. Advisor（`/api/ai`）、Calendar（`?gcal` 状态）、会员（`?card`）。
4. 如用户同意安装依赖：迁移到 WXT + React + TypeScript + Zod + Vitest（来源：npm registry）。当前纯 ES module + JSDoc 的结构可以平移。
5. 打包 Inter / Geist Mono 字体文件（需同意下载）。
6. 第二阶段：Vergil 官网页面内信息（座位、趋势、CULPA、悬停课程卡片、My Planner）已完成；之后可以把选课人数曲线也画到 Vergil 的 section 行里、把老师档案按需拆成小文件（需要改网站的数据构建），以及在其他已授权的哥大页面上自动识别课程编号。
7. 商店上架材料（隐私说明、截图）——本次不发布。
