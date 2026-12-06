# Microsoft Edge Add-ons 上架材料

在 Partner Center（https://partner.microsoft.com/dashboard/microsoftedge/overview）提交。下面每一项都可以直接复制。

## 文件

| 用途 | 文件 |
|---|---|
| Package（扩展包） | `extension/release/antivergil-edge-0.5.0.zip`（`node scripts/build.mjs --release` 生成，manifest 在 zip 根目录） |
| Store logo（1:1，128–300 px） | `extension/release/store-logo-256.png`（即网站图标 `assets/favicon.png`） |
| Screenshots（可选，1280×800 或 640×480） | 暂无。建议在真实安装后截：课程列表上的数字、悬停课程卡片、左下角 “Add to My Planner” 卡片（截图前确认画面里没有姓名、UNI 等个人信息） |

## Properties

- **Category**：Productivity（备选 Education）
- **Privacy policy**：需要 → `https://antivergil.cc/extension/#privacy`
- **Website**：`https://antivergil.cc/extension/`
- **Support contact**：`zk2332@columbia.edu`
- **Mature content**：No

## Store listing（English）

**Display name**（来自 manifest）
Antivergil – Columbia Course Planner

**Short description**（来自 manifest，131 字符）
Unofficial companion for Columbia’s Vergil: course search, plans, conflicts, seats and CULPA ratings. Not affiliated with Columbia.

**Description**

Antivergil puts the information you need for course planning directly on Columbia's Vergil (vergil.columbia.edu).

On Vergil:
• Every course and section shows how full it is, the 7-day enrollment change and its CULPA rating.
• Rest the pointer on a course for its enrollment trend this term, CULPA ratings by instructor and how often it has been offered.
• Courses and sections are marked when they overlap a class in your My Planner or your Antivergil plan.
• Courses you planned on antivergil.cc are listed in a small card. Review the list, and the extension presses Vergil's own “Add to Plan” for each one. It only changes My Planner and never registers you for classes.

Anywhere:
• Search Columbia courses from the toolbar or the side panel.
• Keep a plan with credits and time conflicts.
• Select a course code on any page and look it up.

Privacy: course data comes from antivergil.cc's public files. What the extension reads on Vergil stays in your browser and is never sent to a server. Access to Columbia websites is optional and asked for only when you turn it on.

Antivergil is an independent student project and is not affiliated with, endorsed by or made by Columbia University. “Vergil” is the name of Columbia's course planning system.

**Search terms**（最多 7 个）
Columbia, course planner, Vergil, CULPA, class schedule, registration, Antivergil

## Notes for certification（给审核员的说明）

The extension works on two sites:
1. antivergil.cc (public course data; no sign-in needed for search, course details, plan and conflicts — open the toolbar popup or the side panel and search "COMS W4111").
2. vergil.columbia.edu, Columbia University's course planner. It needs a Columbia student login, which reviewers will not have. On that site the extension only adds read-only labels and a course card to the course search page, and — after the user confirms a list — presses the site's own "Add to Plan" button. It never submits registration.

Access to *.columbia.edu is an optional host permission, requested from the Settings page only when the user turns it on. No remote code is loaded; all scripts are in the package. No analytics.

## 权限说明（如果被问到）

| 权限 | 理由 |
|---|---|
| storage | 在本地保存设置、选课计划、课程目录缓存 |
| sidePanel | 在侧边栏显示搜索、课程详情和计划 |
| activeTab, scripting | 用户要求时在当前页面查找课程编号；在 Vergil 和 antivergil.cc 上运行页面助手 |
| contextMenus | 选中文字后右键 “Search Antivergil for …” |
| host: antivergil.cc, antivergil-schedule.netlify.app | 读取公开课程数据；读取用户在 antivergil.cc 保存的计划；连接账号后同步计划 |
| optional host: *.columbia.edu | 在 vergil.columbia.edu 上显示信息并添加到 My Planner；默认不授予 |

## 提交后

1. 上传 zip 后，Partner Center 的 “Extension overview / Package” 会显示 **CRX ID**（32 个 a–p 字母）。把它发给 Claude。
2. 在 Netlify（antivergil-schedule → Site configuration → Environment variables）设置
   `EXTENSION_ORIGINS = chrome-extension://<CRX ID>`（加上测试用的解压版 ID，逗号分隔）。
3. 之后推送 main：后端（extension-auth、数据库迁移）和网站（`/extension/`、`/extension-link/`）一起上线，只触发一次 Netlify 部署。
4. 审核通过后，把 `/extension/` 页面上 “Microsoft Edge” 按钮换成商店链接。
