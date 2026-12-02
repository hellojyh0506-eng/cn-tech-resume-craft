# Changelog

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
