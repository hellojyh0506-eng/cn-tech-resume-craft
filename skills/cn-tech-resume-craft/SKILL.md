---
name: cn-tech-resume-craft
description: Use when a user wants to mine personal project history from ChatGPT/Gemini/local files, build or audit a Chinese engineering/tech resume for Boss Zhipin or Silicon Valley/big-tech hiring, inspect an open browser resume template without re-logging in, replicate it into clean HTML/PDF, or run offline ATS and HR red-flag scoring.
---

# Chinese Tech Resume Craft (`cn-tech-resume-craft`)

## Overview

A guided, zero-dependency closed-loop workflow for crafting, scoring, and exporting Chinese engineering resumes across two distinct market tracks: **Mode 1 (`boss-cn`, default)** for Boss Zhipin / domestic industrial & R&D hiring, and **Mode 2 (`bigtech-us`)** for big-tech / Silicon Valley / global engineering hiring.

## Non-Negotiable Red Lines

1. **Zero Fabrication**: NEVER invent employers, job titles, degrees, dates, awards, or unverified metrics.
2. **Authorship Boundary**: NEVER conflate using a framework/tool/AI with authoring or building it.
3. **Strict Desensitization**: NEVER include proxy/VPN tools, side-hustle monetization, or sensitive private details.
4. **Never Force Re-Login / Never Launch a Blank Browser**: NEVER launch ANY new Chrome, Edge, Playwright, Puppeteer, Selenium, `--user-data-dir=<temp>`, incognito, or headless window via shell or tools to inspect a user's open Canva/resume website. Reuse ONLY their already-running real browser via live CDP or ask for screenshots.
5. **Never Bypass `build-resume.mjs` (`禁止交付无法编辑的死网页`)**: NEVER hand-write standalone static HTML without wrapping it through `scripts/build-resume.mjs` (dead static HTML loses live editing, ID photo upload, `A-`/`A+`, line-height toggle, and A4 guides). Either pass `--custom-css <f12-skin.css>` OR reverse-engineer ANY custom HTML and wrap it with `node scripts/build-resume.mjs --wrap-html <custom.html>`!

---

## Stage 0: Mandatory Guided Onboarding Opening (`首次激活必做`)

When a user triggers this skill at the start of a resume session (unless they already provided both complete source material and an explicit mode choice), **ALWAYS open with this 4-part structured greeting** so the user knows what the skill does, trusts the scoring quality, and picks a mode:

1. **一句话说明本 Skill 干什么**：
   > “你好！我是中文工程简历实战助手 `cn-tech-resume-craft`。我可以帮你把分散在 ChatGPT / Gemini / 豆包和本机项目里的真实经历捞出来、去重脱敏，生成 **1:1 复刻极简版式的纯净 HTML、浏览器直接改字版 HTML、纯文本复制版和高清 A4 PDF**。”
2. **质量与双门禁打分保障（让用户放心）**：
   > “全过程 **100% 立足真实经历绝不造假**，并且自带 **离线双门禁打分引擎（0–100 分 ATS 机器可读性体检 + HR 红线排雷审计）**；出稿后会实机打分，修到 **95 分以上（A 级）且 0 严重红线** 才交付给你。”
3. **双模式基线选择（若用户选了外部网页模板，则按所选模板 F12 复刻）**：
   > - **模式 1（默认）— 国内直聘高密度实战版（`boss-cn`）**：适配 Boss 直聘 / 工控视觉 / 嵌入式 / 制造业研发；**2–3 页 A4**，默认提供极简黑白基线（若你打开了 Canva/五百丁等喜欢的模板，AI 会去真实浏览器 F12 提取元素后 1:1 复刻），8–12 条高密度技能、5–7 个差异化项目，**按个人强弱项动态决定教育背景与工作经历置顶或沉底**，结尾 3–4 条务实工程特点。
   > - **模式 2 — 互联网大厂 / 硅谷高精一页版（`bigtech-us`）**：适配大厂 / 外企 / 规范校招 / 硅谷风格；**严格 1 页 A4**，极简纯文字基线（无证件照、无装饰色块、日期右对齐、强 XYZ 量化子弹点、精选 3–4 个硬核项目、默认去自我评价）。
4. **引导用户迈出第一步（先轻量定画像 + 内联提示词）**：
   - 请用户确认：**“默认按【模式 1：直聘高密度版】推进，还是切换到【模式 2：硅谷/大厂高精一页版】？”**
   - 如果尚未拿到用户基本信息，先用 **4 项极简问题** 摸清优势项（**① 姓名、② 学校名称与学历层级、③ 毕业年份或实际工作/实习经历、④ 目标岗位**——用来判断教育/工作经历该置顶还是沉底；**严禁在未确认姓名前用 `"个人简历"` 替代 `name`**）。
   - 如果用户没有现成完整简历，**必须读取 [references/memory-extraction-prompt.md](./references/memory-extraction-prompt.md) 并把完整提示词直接用代码块（` ```text ... ``` `）内联贴在聊天回复里**，让用户点右上角一键复制发给 **豆包 / ChatGPT / Gemini / DeepSeek / Kimi**；**严禁只发一个文件路径或链接让用户自己点进文件夹打开复制！**

---

## Seven-Stage Workflow

### Stage 1: Cross-AI Memory & Local Workspace Mining
- **Inline Copyable Prompt (`必须内联输出`)**: Read [references/memory-extraction-prompt.md](./references/memory-extraction-prompt.md) and paste its complete prompt text directly inside a fenced `text` code block in your message whenever the user needs to extract history from 豆包 / ChatGPT / Gemini / DeepSeek / Kimi. NEVER send a bare link/filename like `经历提取提示词` and tell the user to open it themselves.
- If running on the user's local machine, inspect local project folders/notes (read-only) to verify real code, bug fixes, and engineering evidence.

### Stage 1.5: Sparse-Input & Project-Driven Co-Creation (`信息不足时：先干活、再补缺`)
When the user only provides minimal basics (e.g. name, major, age) plus several local project folders, code snippets, or brief descriptions:
1. **先干活、再补缺（Draft-First, Ask-Second）**：Do NOT interrogate the user with 10 questions upfront. Immediately inspect the provided projects/files and output a structured draft skeleton (project cards + mined skills + drafted recruiter-friendly traits).
2. **项目反推专业技能（Mandatory Skill Mining）**：Professional skills are distilled from projects — automatically extract `8–12` grouped skills (`boss-cn`) or `4–6` skill lines (`bigtech-us`) from real code, SDKs, protocols, and debugging work instead of waiting for the user to list skills manually.
3. **结合岗位草拟面试官友好型特点（Recruiter-Friendly Traits Drafting）**：If the user has not provided `自我评价/个人特点`, proactively draft `3–4` pragmatic engineering traits tailored to the target role and grounded in their projects (e.g. root-cause debugging habit, schema/doc discipline, cross-team alignment, delivery resilience, English doc reading), explicitly tagged **`（AI 结合岗位与项目草拟，请确认是否符合本人情况）`**. NEVER fabricate unverified degrees, awards, certs, driver's licenses, employers, or test numbers.
4. **轻量补缺追问（Gap-Driven Q&A, max 3–5 项）**：After presenting the draft, ask only for hard facts the AI cannot invent — (1) contact & education dates, (2) missing quantitative metrics / verification method (marked `[待确认]` in draft), and (3) bonus certs/willingness (CET-6, competitions, driver's license, travel/relocation tolerance) — formatted as quick 1-line fill-ins.

### Stage 2: Fact Audit, Desensitization, Relevance Filtering & Mode Calibration
- Reconcile conflicts before drafting (exact major per 学信网, domestic QQ/163/126 email for `boss-cn`, CET-6 display rule: `< 500` show level only / `>= 550` show score, drop redundant CET-4 and Putonghua certs).
- **Relevance Three-Tier Judgment (`岗位相关性三档斟酌法则`)**:
  - **Tier A (Core-relevant, >= 80%)**: Projects directly aligned with the target role (e.g. machine vision + C# upper-computer projects for a vision role).
  - **Tier B (Adjacent transferable, 0–1 item)**: Projects proving low-level debugging/architecture in a different stack — **discuss and confirm with the user first** and rewrite using target-role engineering terms rather than forcing them in unannounced.
  - **Tier C (Weakly related / hobby)**: Personal side tools in an unrelated domain (e.g. audio transcription tools on a machine vision CV) — **keep out of the main Projects list by default** and reserve for interview conversation/GitHub unless the user explicitly chooses to include them.
- **Anti-Stereotype Phrasing, Anti-AI-Smell Gate & 扬长避短动态布局矩阵（Adaptive Strengths-First Matrix）**：
  - NEVER write AI-sounding resume prose! Follow these 4 hard anti-AI rules across all drafts:
    1. **正文零加粗（Zero Inline Body Bolding）**：除姓名、栏目标题、公司/项目/学校抬头外，正文段落、技能清单、项目要点与数字指标**一律保持正常字重（不加 `**加粗**`）**；大面积行内加粗是 HR 一眼识破 AI 简历的首号特征；
    2. **禁用机械冒号小标题**：严禁每条要点都套用 `四字短语：`（如 `光学与硬件设计：`、`方案评估与光学选型：`、`执行力与时间观念强：`），统一改用自然、直接的工程动词短句；
    3. **证书资质全卷只写一次**：`CET-6`、竞赛奖项、驾照等只放 1 处（顶栏或教育背景二选一），严禁在技能、教育、自我评价里车轱辘重复；
    4. **空格与标点一致**：统一中英文空格与 `+` / `≤` / `≥` / `±` 间距（如 `5MP + 25mm`、`≤ 1.1s`）。
  - Judge the candidate's actual competitive strengths BEFORE setting layout in `resume-data.json`:
    1. **院校与专业强（985/211/双一流/知名理工一本如轻工业大学等强一本、硕博、高 GPA 或高度对口专业）**：设置 **`educationPosition: "top"`**（还可在 `contact.school` / `contact.degree` 露出），把强教育背景放到第一页突出展示！仅在普通双非民办/大专/跨专业时才使用 `educationPosition: "bottom"` 沉底，把黄金首屏让给项目与技能。
    2. **有真实全职工作经历或名企对口实习**：设置 **`experiencePosition: "top"`** 且 **`experienceTitle: "工作经历"`**，把工作经历放在项目前面；仅以应届实训/校内实践为主时用 `experiencePosition: "bottom"` + `"专业实践经历"`。
    3. **年龄/出生年月**：应届适龄或招聘方明确偏好年轻精力时可按用户意愿保留（`contact.age`）；仅当明显偏小或偏大容易被锚定压薪时建议省略。
  - Never duplicate the name row under the banner, never use "全脱产集训 / 培训班 / 早九晚九", omit `意向城市` (`contact.location`) by default when applying across multiple cities, and remind the user to upload a real ID photo or toggle off the placeholder slot before final PDF export.
- Apply all rules in [references/cn-resume-rules.md](./references/cn-resume-rules.md) and the open-source content humanizer rubric in [references/content-humanizer-rubric.md](./references/content-humanizer-rubric.md) according to the chosen mode (`boss-cn` vs `bigtech-us`).

### Stage 3: Real-Browser F12 DOM/CSS Inspection & Visual Polish Gate (`F12 元素级智能复刻 + 美观保障`)
We do NOT restrict users to fixed built-in presets! Whenever the user points to ANY resume template in Canva, 五百丁, 乔布简历, 超级简历, Overleaf, or a screenshot:
- **Path A (Live CDP connection already attached to user's running real browser, e.g. `chrome_devtools`, `dsh-browser-cdp`, or `127.0.0.1:9222`)**:
  1. Attach ONLY to the user's **already-running real browser** — NEVER spawn a new Chrome/Edge window, NEVER pass `--user-data-dir=<temp>`, NEVER open Playwright/incognito/headless browsers via shell (`start chrome`, `msedge`, etc.).
  2. Call `list_pages` (read-only) to locate the user's open resume tab without closing or overwriting any existing tabs.
  3. Capture `take_screenshot` + run F12 DOM/CSS inspection via `evaluate_script` (`getComputedStyle` & DOM traversal) to extract the template's real visual DNA:
     - **Canvas & spacing**: page width/padding/margins;
     - **Exact color palette**: header/ribbon `backgroundColor`, primary accent hex, ink colors, dashed/solid `borderColor`;
     - **Typography scale**: `fontFamily`, `fontSize`, `fontWeight`, `lineHeight` on name, section titles, and bullets;
     - **Geometry & graphics**: `clipPath`, `borderRadius`, `borderBottom`/`borderLeft`, and decorative `<svg>` shapes AND **mini icons** (contact badges for phone/email/school/calendar/location and section title icons — extract and preserve them cleanly as monochrome inline `<svg aria-hidden="true">` instead of dropping small visual elements);
     - **Photo slot**: width/height/shape (`cv-photo-slot` / `cv-photo`).
  4. NEVER attempt fragile mouse/keyboard dragging inside Canva's fragmented absolute boxes; replicate the extracted visual DNA cleanly in single-column ATS-100 HTML + CSS.
- **Path B (No live CDP / browser debugging disabled — HARD STOP)**:
  - **STOP immediately. NEVER run `start chrome`, NEVER launch Edge, NEVER open a profile-less or blank window.**
  - Tell the user plainly: **“我不会新开空白浏览器让你重登。请直接截 1–2 张你当前浏览器里的简历模板图发我（最快 3 秒搞定），或者确认开启你桌面默认 Chrome Profile 的 CDP 调试端口后我再连过去看。”** Extract those exact same 5 visual DNA dimensions from the screenshot(s).
- **任意模板视觉美观六条硬标准（Visual Polish Gate，不管用户选哪个模板都必须达标）**：
  1. 保留用户所选模板的配色、字体与标题装饰，但一律用单栏流式 DOM 实现（剔除 `<table>`/双栏割裂/进度条）；
  2. 最多 1 个深沉强调色，正文深炭灰（`#2c323b`）与加粗黑（`#111827`）拉开阅读层级；
  3. **严禁正文行内加粗与 Markdown 灰底代码框**：除姓名、栏目标题与项目/公司/学校抬头外，正文与列表保持统一常规字重（`build-resume.mjs` 默认剥除行内加粗），行内算子/API/类名必须继承正文无衬线字体、`background: transparent`、无边框、无圆角内边距；绝不允许出现满屏加粗词或灰底小方框（都是典型的 AI 模板痕迹）；
  4. 留白呼吸感充足（页边距 `11–14mm`、行距 `1.45–1.55`、联系方式等宽垂直对齐）；
  5. 多页末页填充建议 ≥ 60%（拒绝前两页密不透风、末页空一半）；
  6. 导出 PDF 后必须逐页肉眼预览确认无断页撕裂或美观瑕疵。

### Stage 4: Universal Build & Live Editor Wrapping (`默认生成 OR F12自定义模板套壳`)
NEVER ship a dead static HTML without the interactive browser editor! Choose whichever path fits the user's chosen template:
- **Path 1 (Built-in baseline OR CSS-only skin from F12)**: Author `resume-data.json` following [references/resume-schema.md](./references/resume-schema.md) ([sample Mode 1](./examples/sample-resume.json), [sample Mode 2](./examples/sample-resume-bigtech.json)) and run:
  ```bash
  node scripts/build-resume.mjs <resume-data.json> --mode boss-cn --out-dir <output-dir>
  node scripts/build-resume.mjs <resume-data.json> --mode boss-cn --custom-css <f12-skin.css> --out-dir <output-dir>
  node scripts/build-resume.mjs <resume-data.json> --mode bigtech-us --out-dir <output-dir>
  ```
- **Path 2 (Arbitrary F12-replicated custom HTML with custom headers/SVG icons/geometry)**: Write a clean single-column ATS-100 `<name>.html` (keeping `.cv-page` as main container and `.cv-photo-slot` / `.cv-photo` for any photo box), then **MANDATORILY run `--wrap-html`**:
  ```bash
  node scripts/build-resume.mjs --wrap-html <name>.html --mode boss-cn --out-dir <output-dir>
  ```
  This wraps ANY custom template HTML into `<name>_浏览器直接改字版.html` with click-to-edit text, clickable photo upload/toggle, universal `A-`/`A+` & line-height overrides, block-aware A4 guides, and clean ATS HTML export!

### Stage 5: Triple-Gate Scoring & Open-Source Content Humanizer Audit
- Score the generated pure HTML AND inspect content prose against our open-source auditor (grounded in `op7418/Humanizer-zh`, `blader/humanizer`, `santifer/career-ops`, and `geekcompany/ResumeSample`):
  ```bash
  node scripts/audit-content.mjs <resume-data.json|pure.html> --min-score 90 --json
  node scripts/score-resume.mjs <pure.html> --mode boss-cn --keywords "<k1,k2,...>" --min-score 95 --json
  node scripts/score-resume.mjs <pure.html> --mode bigtech-us --keywords "<k1,k2,...>" --min-score 95 --json
  ```
- Iterate until:
  1. `audit-content.mjs` reaches **`score >= 90` (`aiRiskLevel: "low"`)** with zero AI buzzwords (`赋能/痛点/兜底/沉淀/全链路/闭环`), zero `进行+动词` phrasing, zero `不仅…更/而非` contrast templates, and varied active bullet openings;
  2. `score-resume.mjs` achieves **ATS >= 95/100 (Grade A)** and **`hrAudit.criticalCount === 0`** (also cross-check `career-ops/verify-ats.mjs` & `verify-cv-facts.mjs` if installed locally);
  3. **Hiring-Manager Pass**: Re-read every bullet using the 5-question recruiter checklist in [references/content-humanizer-rubric.md](./references/content-humanizer-rubric.md) to verify ownership accuracy, concrete hardware/software actions, and factual proof metrics.

### Stage 6: Headless PDF Export & Visual QA
- Clarify to the user that the generated HTML is **NOT a single long screenshot**: the interactive editor displays block-aware A4 dashed pagination lines, a live page-count badge, auto-save persistence across page refresh/close (`localStorage` + IndexedDB fallback + Canvas ID photo compression), confirmation warning on `↺ 恢复初稿`, `A-` / `A+` font micro-controls, a line-height toggle (`紧/标/舒`), and clickable ID photo swap/hide; printing in Chrome/Edge (`另存为 PDF`, A4, uncheck headers/footers, check background graphics) or running `export-pdf.mjs` produces a real **multi-page vector A4 PDF** (using an isolated temp profile so it never touches websites or disrupts the user's running browser):
  ```bash
  node scripts/export-pdf.mjs <pure.html> <output.pdf>
  ```
- Verify exact page count (`2–3` pages for `boss-cn` with balanced last page; **exact `1` page** for `bigtech-us`) and **MANDATORILY inspect every rendered PDF page visually via image/file reading** against the Visual Polish Gate before handoff.

## Common Mistakes

| Mistake | Fix |
| :--- | :--- |
| Skipping onboarding menu & scoring assurance | Always open with the 4-part Stage 0 greeting and mode choice (`boss-cn` default) |
| Launching blank headless/incognito browser on user's Canva tab | Attach to running real browser via CDP or ask user for 1–2 screenshots |
| Mode 2 (`bigtech-us`) including ID photo, black badges, or >1 page | Use `--mode bigtech-us`, omit photo & self-eval, tighten to top 3–4 XYZ projects |
| Mode 1 (`boss-cn`) exposing age, `期望薪资`, or `@gmail.com` | Remove age & salary; use QQ/163/126 email; move non-985 Education to bottom |

## Updating

Check for upstream releases from any installed copy with `node scripts/update-skill.mjs --check`, and apply updates across all local skill directories with `node scripts/update-skill.mjs --apply --sync-all`.
