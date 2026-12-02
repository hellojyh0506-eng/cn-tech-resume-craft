# `resume-data.json` 数据结构规范

`scripts/build-resume.mjs` 读取标准 UTF-8 JSON 文件并同步生成：
1. 纯净单栏静态 HTML（用于 ATS 满分校验与导出 PDF）
2. 浏览器直接改字版 HTML（支持页面实时改字、换照片、自动排版、本地暂存、导出纯净 HTML）
3. `方案2_逐块复制定稿文本.txt`（用于手动复制到 Canva / Word）

## 内联格式标记与去 AI 味默认规范

所有文本字符串会自动做 HTML 转义防止注入：
- 默认情况下（`theme.allowInlineBold` 未设为 `true`），正文**禁止行内加粗**——构建器会自动剥除 `**...**` 与反引号，保证正文、技能、项目条目与真实人类工程简历一样保持统一常规字重；`skills[].label` 与 `selfEvaluation[].label` 均设为可选项，推荐留空 `""` 直接写自然工程句式（由页面自动编号 `1. 2. 3.`），避免出现 AI 感强烈的“冒号小标题”与加粗堆砌。
- 仅当某个特殊复刻模板确实需要极少量行内加粗时，才显式配置 `"allowInlineBold": true`。

## 双模式与自定义模板配置

| 字段 | 可选值 | 说明 |
| --- | --- | --- |
| `theme.mode` | `"boss-cn"`（默认） / `"bigtech-us"` | `"boss-cn"` 为直聘高密度 2–3 页版；`"bigtech-us"` 为硅谷/大厂极简 1 页版 |
| `theme.customCssPath` | CSS 文件路径 | 可选，把 F12 提取的自定义外部模板 CSS 注入纯净 HTML 与浏览器可编辑版，绝不丢失编辑器能力 |
| `theme.showPhoto` | `true` / `false` | `boss-cn` 默认 `true`（显示右上角证件照/占位）；`bigtech-us` 默认 `false` |
| `theme.allowInlineBold` | `false`（默认） / `true` | 默认关闭正文行内加粗，彻底消除 AI 满屏加粗感；仅结构性标题加粗 |
| `theme.educationPosition` | `"bottom"` / `"top"` | 强校/强一本/985/211/硕博/大厂校招设 `"top"` 第一页突出；普通院校设 `"bottom"` 沉底 |
| `theme.experiencePosition` | `"bottom"` / `"top"` | 有真实全职工作/名企实习设 `"top"` 置前；以项目实训为主默认 `"bottom"` |
| `theme.experienceTitle` | `"工作经历"` / `"专业实践经历"` | 默认：`experiencePosition: "top"` 时为 `"工作经历"`，否则为 `"专业实践经历"` |
| `theme.includeSelfEvaluation` | `true` / `false` | 未填时：`boss-cn` 默认 `true`；`bigtech-us` 默认 `false`（去掉自我评价省空间） |
| `theme.fontSizePt` | 数字（如 `9.5` / `8.7`） | 正文字号（`boss-cn` 默认 `9.5`，`bigtech-us` 默认 `8.7`；编辑器内支持 `A-`/`A+` 实时微调） |
| `theme.lineHeight` | 数字（如 `1.52` / `1.35`） | 正文行距（`boss-cn` 默认 `1.52`，`bigtech-us` 默认 `1.35`；编辑器支持紧/标/舒切换） |

> **任意模板全功能套壳**：如果 Agent 通过浏览器 F12 提取了包含独立 SVG 图标或特殊 DOM 结构的全新模板并直接写入 `<name>.html`，只需运行 `node scripts/build-resume.mjs --wrap-html <name>.html --mode boss-cn`，即可自动生成带全部编辑、换图与 A4 分页能力的 `<name>_浏览器直接改字版.html`。

> **照片与个人可选项提示**：可在 `contact` 中选填 `photoPath`（本地相对/绝对图片路径，构建时自动转 Base64 内嵌）或 `photoDataUrl`，留空时编辑器内可一键上传或隐藏照片位。当学校/专业/年龄属于明显加分项时，还可在 `contact` 中按需选填 `school`（毕业院校）、`degree`（专业学历）与 `age`（出生年月）；`contact.location`（意向城市）在**跨城海投/全国投递时建议留空**。

## 完整示例结构

```json
{
  "outputFileName": "机器视觉工程师-林辰",
  "name": "林辰",
  "targetRole": "机器视觉开发工程师 / C# 上位机软件工程师",
  "contact": {
    "phone": "138-0013-8000",
    "email": "linchen_dev@163.com",
    "location": "",
    "english": "大学英语六级（CET-6）",
    "honors": "蓝桥杯省三等奖 / C1 驾驶证",
    "github": "https://github.com/linchen-dev"
  },
  "summary": "2-4 行高密度技术定位摘要，支持 **加粗**。",
  "skills": [
    { "label": "视觉算法平台", "detail": "熟练应用 **Cognex VisionPro 9.x**、**MVTec Halcon 22.11** ..." }
  ],
  "projects": [
    {
      "title": "一、项目名称",
      "techStack": "VisionMaster 4.2 + C# WPF + Modbus TCP",
      "intro": "可选，1 句话说明物料尺寸、痛点与检测目标。",
      "bullets": [
        "**光学与硬件设计：** ...",
        "**混合算法与防呆：** ...",
        "**上位机与实测结果：** ..."
      ]
    }
  ],
  "experience": [
    {
      "org": "工业机器视觉与上位机软件开发专项工程实践",
      "period": "2026.07 – 2026.11 ｜ 机器视觉开发方向",
      "bullets": [
        "**方案评估与光学选型：** ..."
      ]
    }
  ],
  "education": {
    "school": "某省属理工本科院校",
    "major": "数据科学与大数据技术",
    "degree": "全日制本科",
    "period": "2023.09 – 2027.06",
    "courses": "数据结构与算法、计算机网络、数字图像处理、C# 程序设计、数据库原理。",
    "honors": "大学英语六级（**CET-6**，可无障碍阅读英文原版 SDK 手册） ｜ **蓝桥杯省三等奖** ｜ **C1 驾驶证（手动挡）**"
  },
  "selfEvaluation": [
    { "label": "执行力与时间观念强", "detail": "..." }
  ],
  "theme": {
    "mode": "boss-cn",
    "showPhoto": true,
    "fontSizePt": 9.5,
    "lineHeight": 1.52
  }
}
```
