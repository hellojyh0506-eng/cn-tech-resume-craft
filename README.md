# cn-tech-resume-craft

面向国内与海外工程技术岗位的开源 **Agent Skill 套件**（零第三方 npm 依赖，纯 Node.js 原生运行）。

打通 **“跨 AI 客户端历史记忆挖掘 → 事实核查与脱敏 → 双模式选型 → 复用用户当前浏览器识图/复刻 → 1 份 JSON 生成 3 份同步交付物 → 离线 ATS+HR 双门禁打分 → 无头打印高清 A4 PDF”** 全链路闭环。

---

## 核心亮点

1. **首次激活主动向导 + 打分保障**
   - AI 激活后会先简明说明本 Skill 作用与**离线双门禁打分机制（0–100 分 ATS 解析体检 + HR 红线排雷审计，实测 ≥95/A 才交付）**，打消用户对造假或排版翻车的顾虑。
2. **绝不逼用户重登浏览器 & 提示词直接给全**
   - 检查 Canva / 五百丁 / 乔布简历等网页模板时，明确约束 AI **严禁新开无头/空白浏览器或无 Profile 的 Edge/Chrome**，仅连接用户已打开的真实浏览器或请用户直接发 1–2 张截图；
   - 引导导出跨 AI 记忆时，要求 AI **直接内联贴出完整可复制代码块**（支持豆包 / ChatGPT / Gemini / DeepSeek / Kimi），绝不只丢文件路径让用户翻文件夹。
3. **资料很少也能直接开工（项目反推技能 + 特点草拟）**
   - 即使用户只给基础信息与几个本地项目，AI 也会 **先出初稿再轻量化补缺**：自动从项目中提炼技能栈，并结合目标岗位草拟面试官喜欢的工程特质供用户确认。
4. **双模式切换（默认模式 1）**

| 模式 | 适用场景 | 页数与版式 | 风格与定制能力 |
| --- | --- | --- | --- |
| **模式 1（默认）：`boss-cn`** | Boss 直聘、工控视觉、嵌入式、制造业研发 | **2–3 页 A4** | 默认提供极简黑白高密度基线；**若用户打开任意网页模板，Agent 通过真实浏览器 F12 提取元素 1:1 复刻并用 `--custom-css` / `--wrap-html` 自动套上全套编辑器**，按强弱项动态决定学历/经历置顶或沉底 |
| **模式 2：`bigtech-us`** | 互联网大厂、外企、规范校招、硅谷风 | **严格 1 页 A4** | 硅谷纯文字极简基线（Jake's Resume 风格：居中姓名、无证件照、无装饰色块、日期右对齐、XYZ 强量化子弹点、默认去自我评价） |

5. **一次构建，或给任意自定义模板一键套壳（`scripts/build-resume.mjs`）**
   - `<岗位-姓名>.html`：纯净单栏 ATS-100 静态 HTML（零 `<table>`、零绝对定位、零隐藏字）。
   - `<岗位-姓名>_浏览器直接改字版.html`：Chrome/Edge 打开直接点哪改哪，自带 **双层自动保存缓存（`localStorage` + IndexedDB 兜底 + 证件照自动压缩，刷新/重开不丢稿）、`恢复初稿` 二次确认防误触、防截断块级 A4 分页模拟器与红虚线、页数临界预警徽标、通用 `A-`/`A+` 字号与行距（紧/标/舒）微调、纯文本防污染粘贴、证件照上传/隐藏开关、一键打印标准多页 A4 PDF（非长截图）**。
   - `方案2_逐块复制定稿文本.txt`：可直接复制进 Canva / Word 的纯文本定稿。
   - **`--wrap-html <custom.html>`**：Agent 在真实浏览器 F12 扣下任意第三方网站模板做出纯净 HTML 后，一条命令即可自动套上上述全套可编辑与打印排版面板。
6. **去 AI 味自然排版与视觉美观保障（Anti-AI-Smell & Visual Polish Gate）**
   - 强制执行 **「正文零行内加粗、禁用机械冒号小标题、证书资质只写一次、禁用灰底代码框、标点空格统一、保留单色小图标、末页填充均衡 ≥60%、逐页 PDF 肉眼审图」** 全套门禁，且由 `score-resume.mjs` 离线自动检测 `ai-bold-spam` / `ai-colon-subheading-spam` / `repeated-credential-spam`，彻底消除“AI 模板腔”。

---

## 目录结构

```text
cn-tech-resume-craft/
├── .claude-plugin/
│   ├── plugin.json
│   └── marketplace.json
├── CHANGELOG.md
├── README.md
├── LICENSE
├── scripts/
│   └── release.mjs                   # 维护者一键升级版本号 + E2E 门禁 + 同步本机技能目录
└── skills/
    └── cn-tech-resume-craft/
        ├── SKILL.md
        ├── version.json              # 版本清单与 GitHub 远端更新源
        ├── references/
        │   ├── memory-extraction-prompt.md
        │   ├── cn-resume-rules.md
        │   ├── content-humanizer-rubric.md # 基于 Humanizer-zh / career-ops / ResumeSample 的去 AI 味写作规范
        │   └── resume-schema.md
        ├── examples/
        │   ├── sample-resume.json          # 模式 1（Boss 直聘 3 页版）示例
        │   └── sample-resume-bigtech.json  # 模式 2（硅谷/大厂 1 页版）示例
        └── scripts/
            ├── build-resume.mjs            # 双模式生成 3 份同步文件
            ├── audit-content.mjs           # 基于开源规则的简历内容去 AI 味与面试官视角审计脚本
            ├── score-resume.mjs            # 离线 ATS + 内容人感 + HR 红线三门禁打分
            ├── export-pdf.mjs              # 本机 Chrome/Edge 导出矢量 A4 PDF
            ├── update-skill.mjs            # 零依赖在线检查与一键更新脚本
            └── test-e2e.mjs                # 端到端全闭环测试
```

---

## 快速安装

仓库地址：`https://github.com/hellojyh0506-eng/cn-tech-resume-craft`

### Antigravity / DSH / Claude Code / Codex / OpenCode

将 `skills/cn-tech-resume-craft` 复制到对应客户端的 Skills 目录即可：

```powershell
# Windows PowerShell 一键从 GitHub 克隆并安装
git clone --depth 1 https://github.com/hellojyh0506-eng/cn-tech-resume-craft.git
Copy-Item -Path ".\cn-tech-resume-craft\skills\cn-tech-resume-craft" -Destination "$env:USERPROFILE\.gemini\config\skills\cn-tech-resume-craft" -Recurse -Force
Copy-Item -Path ".\cn-tech-resume-craft\skills\cn-tech-resume-craft" -Destination "$env:USERPROFILE\.agents\skills\cn-tech-resume-craft" -Recurse -Force
```

---

## 命令行快速使用与测试

前置环境：**Node.js >= 20** + 本机已安装 Chrome 或 Edge（仅导出 PDF 时需要）。

```bash
# 1. 运行端到端全闭环测试（覆盖双模式构建、双门禁正反打分、PDF 页数校验、零隐私扫描）
node skills/cn-tech-resume-craft/scripts/test-e2e.mjs

# 2. 模式 1（默认直聘高密度 2-3 页）生成与打分（可选 --custom-css 注入 F12 提取的模板样式）
node skills/cn-tech-resume-craft/scripts/build-resume.mjs skills/cn-tech-resume-craft/examples/sample-resume.json --mode boss-cn --out-dir ./dist
node skills/cn-tech-resume-craft/scripts/score-resume.mjs ./dist/机器视觉工程师-林辰.html --mode boss-cn --keywords "C#,WinForm,WPF,VisionPro,Halcon,VisionMaster,Modbus,TCP,PLC,九点标定,亚像素,深度学习,OCR" --json

# 2b. 或给 Agent 通过 F12 复刻的任意自定义纯净 HTML 一键套上可编辑浏览器面板
node skills/cn-tech-resume-craft/scripts/build-resume.mjs --wrap-html ./dist/custom-template.html --mode boss-cn --out-dir ./dist

# 3. 模式 2（硅谷/大厂 1 页版）生成与打分
node skills/cn-tech-resume-craft/scripts/build-resume.mjs skills/cn-tech-resume-craft/examples/sample-resume-bigtech.json --mode bigtech-us --out-dir ./dist
node skills/cn-tech-resume-craft/scripts/score-resume.mjs ./dist/机器视觉研发工程师-林辰-大厂一页版.html --mode bigtech-us --keywords "C#,WPF,WinForm,VisionPro,Halcon,VisionMaster,Modbus,TCP,PLC,九点标定,亚像素" --json

# 4. 导出 A4 PDF
node skills/cn-tech-resume-craft/scripts/export-pdf.mjs ./dist/机器视觉研发工程师-林辰-大厂一页版.html ./dist/bigtech.pdf
```

---

## 在线检查与一键更新（更新接口）

### 给已安装用户：检查并升级到最新版

```bash
# 查看当前本地版本
node skills/cn-tech-resume-craft/scripts/update-skill.mjs --version

# 检查 GitHub 远端是否有新版本（优先读取 version.json，失败自动回退 GitHub Releases API）
node skills/cn-tech-resume-craft/scripts/update-skill.mjs --check

# 一键拉取最新版并同步更新当前目录 + ~/.gemini/config/skills + ~/.agents/skills（带失败自动回滚）
node skills/cn-tech-resume-craft/scripts/update-skill.mjs --apply --sync-all
```

### 给维护者：后续改版与发版流程

```bash
# 1. 一键同步更新 version.json / plugin.json / marketplace.json + 跑全套 E2E 门禁 + 同步本机双目录
node scripts/release.mjs --bump 1.3.0 --sync

# 2. 补齐 CHANGELOG.md 后推送并发布 GitHub Release
git add -A && git commit -m "chore(release): v1.3.0"
git tag -a v1.3.0 -m "Release v1.3.0"
git push origin main --tags
gh release create v1.3.0 --repo hellojyh0506-eng/cn-tech-resume-craft --title "v1.3.0" --notes-file CHANGELOG.md
```

### 后续功能扩展入口

* **新增简历视觉模板风格**：在 `skills/cn-tech-resume-craft/scripts/build-resume.mjs` 的 `VALID_STYLES` 与 `buildCoreCss()` 追加单栏风格预设；
* **新增 HR 排雷 / ATS 规则**：在 `skills/cn-tech-resume-craft/scripts/score-resume.mjs` 的 `auditResumeHtml()` 中追加规则条目并在 `test-e2e.mjs` 补正反用例；
* **版本清单元数据**：`skills/cn-tech-resume-craft/version.json` 与 GitHub Releases 共同作为客户端无依赖更新检测接口。

---

## License

MIT
