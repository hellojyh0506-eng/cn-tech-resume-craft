# Changelog

## v1.8.0 (2026-12-02)

### Open-Source AI-Trace Content Auditor & Recruiter-Grade Engineering Prose
- **Added `scripts/audit-content.mjs` (0 external dependencies)**: Deterministic 10-point content humanizer & hiring-manager auditor grounded in `op7418/Humanizer-zh` (MIT), `blader/humanizer` (MIT), `santifer/career-ops` (`recruiter-side.md` / `hm-audit.md`), and `geekcompany/ResumeSample`. Detects AI buzzwords (`赋能/痛点/兜底/沉淀/全链路/闭环`), false contrast (`不仅…更/而非`), `进行+动词` padding, repetitive 2-char bullet openings (`熟练x7`), stacked `的` clauses, punctuation slop, inline bolding, robotic colon subheadings, filler clichés, weak passive ownership, and unquantified projects on both `.json` and `.html` inputs.
- **Integrated into `score-resume.mjs` (Triple-Gate Audit)** and documented in `references/content-humanizer-rubric.md`, `SKILL.md` Stage 5, and `cn-resume-rules.md`.
- **Rewrote sample resumes (`examples/sample-resume.json`, `examples/sample-resume-bigtech.json`)**: Eliminated every AI-writing trace (`51 -> 100/100 low risk` in `boss-cn`, `88 -> 100/100 low risk` in `bigtech-us`), varied skill-list openings, replaced passive `参与` phrasing with active truthful engineering deliverables, and tightened self-evaluation into grounded field habits.

## v1.7.0 (2026-12-02)

### Full Anti-AI-Smell Overhaul & Visual Hierarchy Refinement
- **Zero inline body bolding (`build-resume.mjs`, `SKILL.md`, `cn-resume-rules.md`)**: Stripped inline `**bold**` markers from body copy by default (`theme.allowInlineBold: false`) and removed hardcoded `<strong>` wrappers inside skills, project intro/bullets, education details, contact field labels, and self-evaluation — keeping bold strictly on structural anchors (name, section ribbons, project/org/school titles) like authentic human-crafted Word/Canva resumes.
- **Automated anti-AI-smell linting (`score-resume.mjs`)**: Added deterministic detection for `ai-bold-spam` (>= 4 inline `<strong>/<b>` tags in body copy), `ai-colon-subheading-spam` (>= 6 robotic `Label：` bullet prefixes), `repeated-credential-spam` (same certificate like `CET-6`/`C1` repeated >= 3 times), and expanded cliché/AI-buzzword detection.
- **Visual hierarchy & proportion polish (`boss-cn` & `bigtech-us`)**:
  - Removed the redundant double black horizontal bar between `.top-banner` and `个人信息`; softened `.cv-role` and `.sec-en` subtitle weights and lightened right-aligned `.item-meta` tech-stack/period weights to contrast cleanly with bold titles;
  - Switched `boss-cn` skills, experience, and self-evaluation to clean numbered lists (`ol.num-list`) supporting optional/empty `label` (`label: ""`) for natural engineering sentences, and calibrated ID photo frame to `22mm × 29mm`.
- **Rewritten sample JSONs (`examples/sample-resume.json`, `examples/sample-resume-bigtech.json`)**: Rewritten into natural direct engineering sentences with zero inline bolding, zero robotic colon subheadings, zero credential repetition, and unified operator/spacing punctuation.

## v1.6.0 (2026-12-02)

### Natural Resume Typography, Canva Icons & Crash-Safe Browser Persistence
- **Removed AI-looking gray `<code>` boxes in both modes (`build-resume.mjs`, `SKILL.md`, `cn-resume-rules.md`)**: Inline `<code>` tokens now seamlessly inherit the body sans-serif font with `background: transparent`, zero borders, and zero pill padding — matching authentic human-authored Word/LaTeX/Canva resumes while keeping `**bold**` available when emphasis is needed.
- **Canva monochrome mini-icons & `个人信息` header (`boss-cn`)**: Added crisp 12px inline `<svg aria-hidden="true">` contact icons (phone, email, school, degree, age, city, English, honors, GitHub) and the `个人信息 Personal information` section ribbon in the `boss-cn` baseline while maintaining 100/100 Grade A ATS compliance; updated `SKILL.md` Stage 3 F12 rules to preserve mini icons cleanly.
- **Reset confirmation guard + dual-layer browser auto-save (`localStorage` + IndexedDB fallback)**:
  - `↺ 恢复初稿` now prompts an explicit `window.confirm(...)` warning before clearing browser edits, photos, or font settings.
  - Added offscreen `<canvas>` ID photo auto-compression (`<= 480px` JPEG `0.88`) to prevent `QuotaExceededError`, automatic `localStorage` + IndexedDB sync with timestamp recovery across page refreshes and browser close/reopen, `beforeunload`/`visibilitychange` flush, and a live `✅ 已自动保存 HH:MM:SS` status badge in the toolbar.

## v1.5.0 (2026-12-02)

### Template-Agnostic Agent Architecture
- **Removed hardcoded theme bloat (`canva-blue` / `navy-exec` / `slate-tech`)**: Keeps only two clean market baselines (`boss-cn` and `bigtech-us`) instead of maintaining an endless catalog of built-in skins.
- **Universal `--wrap-html <custom.html>` editor engine**: Any custom single-column ATS HTML template an Agent reverse-engineers from F12 DOM/CSS inspection (`evaluate_script` + `getComputedStyle`) can be wrapped into a full live Chrome editor (click-to-edit, ID photo upload/toggle, universal `@editor-overrides` `A-`/`A+` & line-height adjustments, block-aware A4 pagination guides, and clean ATS HTML export).
- **F12 Visual DNA Extraction Protocol (`SKILL.md` Stage 3 & Stage 4)**: Guides Agents to extract canvas geometry, color tokens, typography scale, SVG/border shapes, and photo framing directly from the user's running browser template and deliver through `--custom-css` or `--wrap-html`.

## v1.4.0 (2026-12-02)

### Accuracy, Template Fidelity & Adaptive Strategy
- **Block-aware A4 print pagination simulator (`build-resume.mjs`)**: Replaced naive `scrollHeight / printablePx` math with DOM block-aware break simulation respecting CSS `break-inside: avoid` & `break-after: avoid` (so cards/sections pushed cleanly to the next page in Chrome Print are predicted accurately in the editor, with a 92%+ boundary amber warning).
- **Built-in `canva-blue` 1:1 style + `--custom-css` / `theme.customCssPath` hook**: Added faithful Canva navy-trapezoid + arrow-bar template (`canva-blue`) plus external CSS override injection so custom templates always retain full live editing, photo upload, `A-`/`A+`, line-height toggle, and A4 guides.
- **Never bypass `build-resume.mjs` (`SKILL.md` Red Line #5)**: Strictly forbids AI from hand-writing dead static HTML outside `build-resume.mjs`.
- **Adaptive Strengths-First Matrix (`扬长避短动态布局矩阵`)**: Added 4-line initial profile check (name, school tier, work history, target role), `theme.experiencePosition` (`top|bottom`), `theme.experienceTitle`, and optional `contact.school`/`degree`/`age` so strong schools and real full-time employment are highlighted on Page 1 rather than dogmatically pushed to the bottom.

## v1.3.0 (2026-12-02)

### Real-World UX Improvements
- **Hard-stop real-browser guard (`SKILL.md` Red Line #4 & Stage 3)**: Strictly forbids launching new/profile-less Chrome, Edge, Playwright, or headless browsers via shell; stops and asks for 1–2 screenshots or a live default-profile CDP endpoint instead of forcing re-login.
- **Inline copyable memory prompt (`SKILL.md` Stage 0 & Stage 1)**: Mandates pasting the full memory extraction prompt directly inside a fenced `text` code block for 豆包 / ChatGPT / Gemini / DeepSeek / Kimi — never sending only a file link for users to open manually.
- **Sparse-input project-driven co-creation (`SKILL.md` Stage 1.5 & `cn-resume-rules.md` Section 8)**: Introduces "Draft-First, Ask-Second" when users provide minimal info + project folders: automatically mines skills from projects, drafts recruiter-friendly engineering traits tagged for user confirmation, and asks 3–5 crisp gap-only follow-up items.

## v1.2.0 (2026-12-02)

### Features & Fixes
- **Fixed interactive `A-` / `A+` font-size scaling**: Repaired template-literal regex backslash escaping in `build-resume.mjs` so live font adjustments genuinely rewrite `#cv-core-style` and refresh A4 dashed pagination lines.
- **Line-height & style controls in editor**: Added `行距:紧/标/舒` toggle (`#btnLineHeight`), live `#styleSelect` dropdown, and clean pure-HTML export sanitization (removes `#photoSlot`, editor `title`, and placeholder click prompts).
- **Multi-style ATS-100 presets (`--style`)**: Added `canva-bw` (default), `navy-exec`, `slate-tech`, and `silicon-minimal`, all passing `score-resume.mjs` & `career-ops/verify-ats.mjs` 100/100 Grade A.
- **Typography & Visual Polish Gate**: Styled inline `<code>` tokens with subtle sans-serif pills, widened margins/line-height (`12mm 14mm`, `9.5pt / 1.52`), fixed symmetrical contact columns, and added 6-rule Visual Polish Gate in `SKILL.md` / `cn-resume-rules.md`.
- **Cross-city guidance**: Removed hardcoded `意向城市` from default templates and added `hardcoded-target-city` info hint in `score-resume.mjs`.
- **Versioning & Self-Update Interface**: Added `version.json`, `scripts/update-skill.mjs` (`--check` / `--apply --sync-all` / `--version`), `--version` on `build-resume.mjs`, and maintainer `scripts/release.mjs`.

## v1.1.0 (2026-12-01)
- Added dual-mode system (`boss-cn` 2–3p high-density vs `bigtech-us` 1p Jake's Resume style), real-time A4 pagination dashed guides, plain-text paste guard, `contact.photoPath` embedding, and 3-tier project relevance rules.

## v1.0.0 (2026-12-01)
- Initial release of `cn-tech-resume-craft`: cross-AI memory extraction prompt, real-browser inspection workflow, dual-gate ATS/HR offline scorer, zero-dependency HTML/PDF builder, and E2E test suite.
