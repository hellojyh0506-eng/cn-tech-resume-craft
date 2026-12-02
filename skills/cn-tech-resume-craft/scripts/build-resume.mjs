#!/usr/bin/env node

/**
 * build-resume.mjs — Zero-dependency dual-mode Chinese engineering resume builder & universal editor wrapper.
 *
 * Modes:
 *   boss-cn (default)  — 2–3 page Boss Zhipin / industrial engineering high-density baseline
 *   bigtech-us         — 1 page Silicon Valley / Big-Tech minimalist text-only baseline (Jake's Resume inspired)
 *
 * Emits 3 synced deliverables into --out-dir:
 *   1. <baseName>.html                  (pure ATS-100 static single-column HTML)
 *   2. <baseName>_浏览器直接改字版.html   (live Chrome editor with draft save, photo swap & A4 print guides)
 *   3. 方案2_逐块复制定稿文本.txt         (plain text organized for manual Canva/Word pasting)
 *
 * Or wrap ANY Agent-replicated custom pure HTML template with the full interactive editor:
 *   node build-resume.mjs --wrap-html <custom.html> [--mode boss-cn|bigtech-us] [--out-dir <dir>]
 *
 * Usage:
 *   node build-resume.mjs <resume-data.json> [--mode boss-cn|bigtech-us] [--custom-css <file.css>] [--out-dir <dir>]
 *   node build-resume.mjs --wrap-html <custom.html> [--mode boss-cn|bigtech-us] [--out-dir <dir>]
 *   node build-resume.mjs --help
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const VALID_MODES = new Set(['boss-cn', 'bigtech-us']);

function showHelp() {
  console.log(`Usage:
  node build-resume.mjs <resume-data.json> [--mode boss-cn|bigtech-us] [--custom-css <file.css>] [--out-dir <dir>]
  node build-resume.mjs --wrap-html <custom.html> [--mode boss-cn|bigtech-us] [--out-dir <dir>]

Options:
  --mode <mode>         boss-cn (default, 2-3p high-density) or bigtech-us (1p minimalist)
  --custom-css <file>   Optional CSS override file injected into both pure HTML and interactive editor
  --wrap-html <file>    Wrap any custom single-column ATS HTML template with the live browser editor
  --out-dir <dir>       Output directory (defaults to input file's directory)
  -v, --version         Show current skill version
  -h, --help            Show this help message
`);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineMarkup(raw, allowInlineBold = false) {
  const cleaned = allowInlineBold ? String(raw) : String(raw).replace(/\*\*([^*]+)\*\*/g, '$1');
  const escaped = escapeHtml(cleaned);
  return allowInlineBold
    ? escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>')
    : escaped.replace(/`([^`]+)`/g, '$1');
}

function stripInlineMarkup(raw) {
  return String(raw)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
}

function resolveMode(data, overrideMode) {
  const raw = overrideMode || data?.theme?.mode || 'boss-cn';
  if (!VALID_MODES.has(raw)) {
    throw new Error(`Invalid mode "${raw}". Expected "boss-cn" or "bigtech-us".`);
  }
  return raw;
}

function validateResumeData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Input JSON must be an object.');
  }
  for (const key of ['name', 'targetRole']) {
    if (typeof data[key] !== 'string' || !data[key].trim()) {
      throw new Error(`Missing required string field: ${key}`);
    }
  }
  if (!data.contact || typeof data.contact !== 'object') {
    throw new Error('Missing required object: contact');
  }
  for (const ck of ['phone', 'email']) {
    if (typeof data.contact[ck] !== 'string' || !data.contact[ck].trim()) {
      throw new Error(`Missing required contact field: contact.${ck}`);
    }
  }
  if (!Array.isArray(data.skills) || data.skills.length === 0) {
    throw new Error('Missing or empty array: skills');
  }
  if (!Array.isArray(data.projects) || data.projects.length === 0) {
    throw new Error('Missing or empty array: projects');
  }
  if (!data.education || typeof data.education !== 'object' || !data.education.school) {
    throw new Error('Missing required education object with education.school');
  }
}

function resolveCustomCss(data, baseDir = null, customCssOverride = null) {
  if (typeof customCssOverride === 'string' && customCssOverride.trim()) {
    const rawPath = customCssOverride.trim();
    const resolved = isAbsolute(rawPath) ? rawPath : resolve(baseDir || process.cwd(), rawPath);
    if (existsSync(resolved)) {
      return readFileSync(resolved, 'utf8');
    }
    if (existsSync(resolve(rawPath))) {
      return readFileSync(resolve(rawPath), 'utf8');
    }
    throw new Error(`Custom CSS file not found: ${rawPath}`);
  }
  const themePath = data?.theme?.customCssPath;
  if (typeof themePath === 'string' && themePath.trim()) {
    const resolved = isAbsolute(themePath.trim())
      ? themePath.trim()
      : resolve(baseDir || process.cwd(), themePath.trim());
    if (!existsSync(resolved)) {
      throw new Error(`theme.customCssPath file not found: ${resolved}`);
    }
    return readFileSync(resolved, 'utf8');
  }
  return '';
}

function buildCoreCss(mode, theme = {}, customCss = '') {
  const customBlock = customCss && customCss.trim()
    ? `\n    /* Custom Template Overrides */\n${customCss}\n`
    : '';

  if (mode === 'bigtech-us') {
    const fontSizePt = Number(theme.fontSizePt) > 0 ? Number(theme.fontSizePt) : 8.7;
    const lineHeight = Number(theme.lineHeight) > 0 ? Number(theme.lineHeight) : 1.35;
    const accent = '#111111';
    const titleBorder = '#111111';
    return `
    @page {
      size: A4;
      margin: 9mm 11.5mm;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    html, body {
      background: #f3f4f6;
      color: #1f2937;
      font-family: 'Source Han Sans SC', 'Noto Sans SC', 'Microsoft YaHei', 'PingFang SC', Arial, Helvetica, sans-serif;
      font-size: ${fontSizePt}pt;
      line-height: ${lineHeight};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .cv-page {
      width: 210mm;
      margin: 16px auto;
      padding: 9mm 11.5mm;
      background: #ffffff;
      box-shadow: 0 2px 14px rgba(0, 0, 0, 0.08);
    }

    code {
      font-family: inherit;
      font-size: inherit;
      font-weight: inherit;
      color: inherit;
      background: transparent;
      border: none;
      padding: 0;
    }

    .bt-header {
      text-align: center;
      margin-bottom: 7px;
      padding-bottom: 5px;
      border-bottom: 1.5px solid ${accent};
    }

    .bt-name {
      font-size: 1.95em;
      font-weight: 700;
      letter-spacing: 1.5px;
      color: #000000;
      line-height: 1.15;
    }

    .bt-role {
      font-size: 1.12em;
      font-weight: 600;
      color: ${accent};
      margin-top: 2px;
    }

    .bt-contact {
      font-size: 98%;
      color: #222222;
      margin-top: 3px;
    }

    .bt-contact a {
      color: #111111;
      text-decoration: none;
    }

    .section {
      margin-bottom: 6.5px;
    }

    .section-title {
      font-size: 1.12em;
      font-weight: 700;
      color: ${accent};
      border-bottom: 1.1px solid ${titleBorder};
      padding-bottom: 1.5px;
      margin-bottom: 4px;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      break-after: avoid;
      page-break-after: avoid;
    }

    .sec-en {
      font-size: 85%;
      font-weight: 600;
      color: #4b5563;
      letter-spacing: 0.4px;
    }

    .summary-text {
      font-size: 99%;
      line-height: 1.38;
      color: #1f2937;
    }

    ul.clean-list {
      padding-left: 14px;
    }

    ul.clean-list li {
      margin-bottom: 2px;
      line-height: inherit;
    }

    ul.clean-list li strong {
      color: #111827;
    }

    ol.num-list {
      padding-left: 18px;
    }

    ol.num-list li {
      margin-bottom: 2px;
      padding-left: 2px;
      line-height: inherit;
    }

    ol.num-list li::marker,
    ul.clean-list li::marker {
      color: #52525b;
    }

    .project-card {
      margin-bottom: 5px;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .project-card:last-child {
      margin-bottom: 0;
    }

    .item-header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 14px;
      margin-bottom: 1.5px;
    }

    .item-title {
      font-size: 1.05em;
      font-weight: 700;
      color: #111827;
    }

    .item-meta {
      font-size: 92%;
      font-weight: 400;
      color: #52525b;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .proj-sub {
      font-size: 98%;
      color: #374151;
      margin-bottom: 1.5px;
    }

    .exp-block, .edu-block {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .edu-line {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-weight: 700;
      font-size: 1.03em;
      color: #111827;
      margin-bottom: 1.5px;
    }

    .edu-period {
      font-weight: 400;
      font-size: 94%;
      color: #52525b;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .edu-detail {
      font-size: 98%;
      color: #1f2937;
      margin-bottom: 1.5px;
    }${theme.allowInlineBold ? '' : `

    .summary-text strong, .clean-list strong, .num-list strong, .proj-sub strong, .edu-detail strong {
      font-weight: inherit;
    }`}

    @media print {
      html, body {
        background: #ffffff;
      }
      .cv-page {
        width: auto;
        margin: 0;
        padding: 0;
        box-shadow: none;
      }
    }${customBlock}
    `;
  }

  const fontSizePt = Number(theme.fontSizePt) > 0 ? Number(theme.fontSizePt) : 9.5;
  const lineHeight = Number(theme.lineHeight) > 0 ? Number(theme.lineHeight) : 1.52;

  const topBannerCss = `
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding-bottom: 2px;
      border-bottom: none;
      margin-bottom: 10px;`;
  const nameColor = '#111827';
  const roleColor = '#374151';
  const ringColor = '#374151';
  const sectionTitleCss = `
      display: flex;
      align-items: flex-end;
      gap: 10px;
      border-bottom: 1.25px solid #18181b;
      margin-bottom: 7px;
      break-after: avoid;
      page-break-after: avoid;`;
  const secBadgeCss = `
      display: inline-block;
      background: #111111;
      color: #ffffff;
      font-size: 1.08em;
      font-weight: 700;
      padding: 2.5px 18px 2.5px 9px;
      clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 100%, 0 100%);
      letter-spacing: 0.6px;`;
  const secEnCss = `
      font-size: 88%;
      font-weight: 400;
      color: #52525b;
      padding-bottom: 2px;
      letter-spacing: 0.3px;`;

  return `
    @page {
      size: A4;
      margin: 12mm 14mm;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    html, body {
      background: #f3f4f6;
      color: #2c323b;
      font-family: 'Source Han Sans SC', 'Noto Sans SC', 'Microsoft YaHei', 'PingFang SC', Arial, Helvetica, sans-serif;
      font-size: ${fontSizePt}pt;
      line-height: ${lineHeight};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .cv-page {
      width: 210mm;
      margin: 16px auto;
      padding: 12mm 14mm;
      background: #ffffff;
      box-shadow: 0 2px 14px rgba(0, 0, 0, 0.08);
    }

    code {
      font-family: inherit;
      font-size: inherit;
      font-weight: inherit;
      color: inherit;
      background: transparent;
      border: none;
      padding: 0;
    }

    .top-banner {${topBannerCss}
    }

    .top-left {
      display: flex;
      align-items: baseline;
      gap: 14px;
      flex-wrap: wrap;
    }

    .cv-name {
      font-size: 2.1em;
      font-weight: 700;
      letter-spacing: 2px;
      color: ${nameColor};
      line-height: 1.1;
    }

    .cv-role {
      font-size: 1.1em;
      font-weight: 500;
      color: ${roleColor};
    }

    .top-mark {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 90%;
      color: #4b5563;
      letter-spacing: 0.5px;
    }

    .ring-group {
      display: flex;
      align-items: center;
    }

    .ring {
      width: 12px;
      height: 12px;
      border: 1.5px solid ${ringColor};
      border-radius: 50%;
      margin-left: -4px;
    }

    .personal-section {
      margin-bottom: 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .personal-section .section-title {
      margin-bottom: 6px;
    }

    .contact-section {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 18px;
      margin-bottom: 0;
    }

    .info-grid {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }

    .info-row {
      display: flex;
      gap: 16px;
      font-size: 97%;
    }

    .info-item {
      flex: 1 1 0;
      min-width: 0;
      color: #2c323b;
      display: flex;
      align-items: center;
      gap: 5px;
    }

    .info-icon {
      width: 12px;
      height: 12px;
      flex-shrink: 0;
      fill: #111827;
    }

    .info-text {
      min-width: 0;
    }

    .info-label {
      font-weight: 400;
      color: #374151;
    }

    .info-item a {
      color: #2c323b;
      text-decoration: none;
    }

    .cv-photo-slot {
      width: 22mm;
      height: 29mm;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: center;
      text-align: center;
      font-size: 85%;
      color: #64748b;
      line-height: 1.35;
      flex-shrink: 0;
    }

    .cv-photo {
      width: 22mm;
      height: 29mm;
      object-fit: cover;
      border: 1px solid #cbd5e1;
      display: block;
      flex-shrink: 0;
    }

    .section {
      margin-bottom: 11.5px;
    }

    .section-title {${sectionTitleCss}
    }

    .sec-badge {${secBadgeCss}
    }

    .sec-en {${secEnCss}
    }

    .summary-text {
      font-size: 98%;
      line-height: inherit;
      color: #2c323b;
    }

    .summary-text strong {
      color: #111827;
    }

    ul.clean-list {
      padding-left: 16px;
    }

    ul.clean-list li {
      margin-bottom: 3.5px;
      line-height: inherit;
    }

    ul.clean-list li strong {
      color: #111827;
    }

    ol.num-list {
      padding-left: 18px;
    }

    ol.num-list li {
      margin-bottom: 3.5px;
      padding-left: 2px;
      line-height: inherit;
    }

    ol.num-list li::marker,
    ul.clean-list li::marker {
      color: #52525b;
    }

    .project-card {
      margin-bottom: 10.5px;
      padding-bottom: 8px;
      border-bottom: 1px dashed #d8dde3;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .project-card:last-child {
      border-bottom: none;
      margin-bottom: 2px;
      padding-bottom: 0;
    }

    .item-header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 14px;
      margin-bottom: 3.5px;
    }

    .item-title {
      font-size: 1.03em;
      font-weight: 700;
      color: #111827;
    }

    .item-meta {
      font-size: 90%;
      font-weight: 400;
      color: #52525b;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .proj-sub {
      font-size: 96%;
      color: #374151;
      margin-bottom: 3.5px;
    }

    .proj-sub strong {
      color: #111827;
    }

    .exp-block, .edu-block {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .edu-line {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-weight: 700;
      font-size: 1.01em;
      color: #111827;
      margin-bottom: 3.5px;
    }

    .edu-period {
      font-weight: 400;
      font-size: 94%;
      color: #52525b;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .edu-detail {
      font-size: 96%;
      color: #2c323b;
      margin-bottom: 3px;
    }

    .edu-detail strong {
      color: #111827;
    }${theme.allowInlineBold ? '' : `

    .summary-text strong, .clean-list strong, .num-list strong, .proj-sub strong, .edu-detail strong {
      font-weight: inherit;
    }`}

    @media print {
      html, body {
        background: #ffffff;
      }
      .cv-page {
        width: auto;
        margin: 0;
        padding: 0;
        box-shadow: none;
      }
    }${customBlock}
  `;
}

function sectionTitleHtml(mode, zh, en) {
  if (mode === 'bigtech-us') {
    return `<h2 class="section-title"><span>${escapeHtml(zh)}</span><span class="sec-en">${escapeHtml(en)}</span></h2>`;
  }
  return `<h2 class="section-title"><span class="sec-badge">${escapeHtml(zh)}</span><span class="sec-en">${escapeHtml(en)}</span></h2>`;
}

function contactIconSvg(kind) {
  const paths = {
    phone: '<path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2z"/>',
    email: '<path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z"/>',
    school: '<path d="M12 3 1 9l11 6 9-4.91V17h2V9L12 3zm-7 9.18V16l7 3.82L19 16v-3.82l-7 3.82-7-3.82z"/>',
    degree: '<path d="M18 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM9 4h2v5l-1-.75L9 9V4zm9 16H6V4h1v9l3-2.25L13 13V4h5v16z"/>',
    age: '<path d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z"/>',
    location: '<path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/>',
    english: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.93 9h-3.17a15.3 15.3 0 0 0-1.38-5.02A8.03 8.03 0 0 1 18.93 11zM12 4.04c.83 1.2 1.48 2.94 1.82 4.96h-3.64c.34-2.02.99-3.76 1.82-4.96zM4.26 14a8.18 8.18 0 0 1 0-4h3.38a16.5 16.5 0 0 0 0 4H4.26zm.81 2h3.17a15.3 15.3 0 0 0 1.38 5.02A8.03 8.03 0 0 1 5.07 16zm3.17-10H5.07a8.03 8.03 0 0 1 4.55-3.02A15.3 15.3 0 0 0 8.24 6zM12 19.96c-.83-1.2-1.48-2.94-1.82-4.96h3.64c-.34 2.02-.99 3.76-1.82 4.96zM14.34 13H9.66a14.4 14.4 0 0 1 0-2h4.68a14.4 14.4 0 0 1 0 2zm.04 7.02A15.3 15.3 0 0 0 15.76 16h3.17a8.03 8.03 0 0 1-4.55 4.02z"/>',
    honors: '<path d="M12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2z"/>',
    github: '<path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.15-1.11-1.46-1.11-1.46-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.7-4.57 4.95.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/>',
  };
  const body = paths[kind] || paths.degree;
  return `<svg class="info-icon" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">${body}</svg>`;
}

function buildContactRows(data) {
  const c = data.contact;
  const telDigits = String(c.phone).replace(/[^\d+]/g, '');
  const items = [
    `<div class="info-item">${contactIconSvg('phone')}<span class="info-text"><span class="info-label">手机号码：</span><a href="tel:${escapeHtml(telDigits)}">${escapeHtml(c.phone)}</a></span></div>`,
    `<div class="info-item">${contactIconSvg('email')}<span class="info-text"><span class="info-label">邮箱：</span><a href="mailto:${escapeHtml(c.email)}">${escapeHtml(c.email)}</a></span></div>`,
  ];
  if (c.school) items.push(`<div class="info-item">${contactIconSvg('school')}<span class="info-text"><span class="info-label">毕业院校：</span>${escapeHtml(c.school)}</span></div>`);
  if (c.degree) items.push(`<div class="info-item">${contactIconSvg('degree')}<span class="info-text"><span class="info-label">专业学历：</span>${escapeHtml(c.degree)}</span></div>`);
  if (c.age) items.push(`<div class="info-item">${contactIconSvg('age')}<span class="info-text"><span class="info-label">出生年月：</span>${escapeHtml(c.age)}</span></div>`);
  if (c.location) items.push(`<div class="info-item">${contactIconSvg('location')}<span class="info-text"><span class="info-label">意向城市：</span>${escapeHtml(c.location)}</span></div>`);
  if (c.english) items.push(`<div class="info-item">${contactIconSvg('english')}<span class="info-text"><span class="info-label">英语能力：</span>${escapeHtml(c.english)}</span></div>`);
  if (c.honors) items.push(`<div class="info-item">${contactIconSvg('honors')}<span class="info-text"><span class="info-label">荣誉资质：</span>${escapeHtml(c.honors)}</span></div>`);
  if (c.github) items.push(`<div class="info-item">${contactIconSvg('github')}<span class="info-text"><span class="info-label">GitHub：</span><a href="${escapeHtml(c.github)}">${escapeHtml(c.github)}</a></span></div>`);

  const rows = [];
  for (let i = 0; i < items.length; i += 2) {
    rows.push(`        <div class="info-row">\n          ${items.slice(i, i + 2).join('\n          ')}\n        </div>`);
  }
  return rows.join('\n');
}

function resolvePhotoDataUrl(contact, baseDir) {
  if (typeof contact?.photoDataUrl === 'string' && /^data:image\/[a-z0-9.+-]+;base64,/i.test(contact.photoDataUrl)) {
    return contact.photoDataUrl;
  }
  if (typeof contact?.photoPath === 'string' && contact.photoPath.trim()) {
    const rawPath = contact.photoPath.trim();
    const resolved = isAbsolute(rawPath) ? rawPath : resolve(baseDir || process.cwd(), rawPath);
    if (existsSync(resolved)) {
      const ext = extname(resolved).toLowerCase().replace('.', '');
      const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      const b64 = readFileSync(resolved).toString('base64');
      return `data:${mime};base64,${b64}`;
    }
  }
  return null;
}

function buildBigTechHeader(data) {
  const c = data.contact;
  const telDigits = String(c.phone).replace(/[^\d+]/g, '');
  const parts = [
    `<a href="tel:${escapeHtml(telDigits)}">${escapeHtml(c.phone)}</a>`,
    `<a href="mailto:${escapeHtml(c.email)}">${escapeHtml(c.email)}</a>`,
  ];
  if (c.location) parts.push(escapeHtml(c.location));
  if (c.english) parts.push(escapeHtml(c.english));
  if (c.github) parts.push(`<a href="${escapeHtml(c.github)}">${escapeHtml(c.github.replace(/^https?:\/\//i, ''))}</a>`);

  return `
    <div class="bt-header">
      <div class="bt-name">${escapeHtml(data.name)}</div>
      <div class="bt-role">${escapeHtml(data.targetRole)}</div>
      <div class="bt-contact">${parts.join(' &nbsp;|&nbsp; ')}</div>
    </div>`;
}

function buildBossHeader(data, interactive, baseDir = null) {
  const showPhoto = data?.theme?.showPhoto !== false;
  let photoHtml = '';
  if (showPhoto) {
    const photoSrc = resolvePhotoDataUrl(data.contact, baseDir);
    if (photoSrc) {
      photoHtml = interactive
        ? `<img class="cv-photo" id="photoSlot" contenteditable="false" alt="一寸证件照" title="点击或用上方按钮替换证件照" src="${escapeHtml(photoSrc)}">`
        : `<img class="cv-photo" alt="一寸证件照" src="${escapeHtml(photoSrc)}">`;
    } else {
      photoHtml = interactive
        ? `<div class="cv-photo-slot" id="photoSlot" contenteditable="false" title="点击或用上方按钮替换证件照">一寸证件照<br>点击替换</div>`
        : `<div class="cv-photo-slot">一寸证件照<br>替换区</div>`;
    }
  }

  return `
    <div class="top-banner">
      <div class="top-left">
        <span class="cv-name">${escapeHtml(data.name)}</span>
        <span class="cv-role">${escapeHtml(data.targetRole)}</span>
      </div>
      <div class="top-mark">
        <div class="ring-group">
          <div class="ring"></div>
          <div class="ring"></div>
          <div class="ring"></div>
        </div>
      </div>
    </div>

    <div class="personal-section">
      ${sectionTitleHtml('boss-cn', '个人信息', 'Personal information')}
      <div class="contact-section">
        <div class="info-grid">
${buildContactRows(data)}
        </div>
        ${photoHtml}
      </div>
    </div>`;
}

function buildCvBodyHtml(data, mode, interactive = false, baseDir = null) {
  const allowInlineBold = data?.theme?.allowInlineBold === true;
  const renderBody = text => renderInlineMarkup(text, allowInlineBold);
  const eduPos = data?.theme?.educationPosition || (mode === 'bigtech-us' ? 'top' : 'bottom');
  const expPos = data?.theme?.experiencePosition || 'bottom';
  const expTitle = data?.theme?.experienceTitle || (expPos === 'top' ? '工作经历' : '专业实践经历');
  const includeSelf = data?.theme?.includeSelfEvaluation !== undefined
    ? Boolean(data.theme.includeSelfEvaluation)
    : mode !== 'bigtech-us';

  const headerBlock = mode === 'bigtech-us'
    ? buildBigTechHeader(data)
    : buildBossHeader(data, interactive, baseDir);

  const summaryHtml = data.summary
    ? `
    <div class="section">
      ${sectionTitleHtml(mode, '核心摘要', 'Summary')}
      <p class="summary-text">${renderBody(data.summary)}</p>
    </div>`
    : '';

  const skillListTag = mode === 'boss-cn' ? 'ol' : 'ul';
  const skillListClass = mode === 'boss-cn' ? 'num-list' : 'clean-list';
  const skillsHtml = `
    <div class="section">
      ${sectionTitleHtml(mode, '专业技能', 'Skills')}
      <${skillListTag} class="${skillListClass}">
${data.skills.map(s => {
  const prefix = s.label && String(s.label).trim() ? `${escapeHtml(String(s.label).trim())}：` : '';
  return `        <li>${prefix}${renderBody(s.detail)}</li>`;
}).join('\n')}
      </${skillListTag}>
    </div>`;

  const projectsHtml = `
    <div class="section">
      ${sectionTitleHtml(mode, '项目经历', 'Projects')}
${data.projects.map(p => {
  const introBlock = p.intro
    ? `\n        <div class="proj-sub">项目介绍：${renderBody(p.intro)}</div>`
    : '';
  const bulletsBlock = (p.bullets || []).map(b => `          <li>${renderBody(b)}</li>`).join('\n');
  return `      <div class="project-card">
        <div class="item-header">
          <div class="item-title">${escapeHtml(p.title)}</div>
          <div class="item-meta">${escapeHtml(p.techStack || '')}</div>
        </div>${introBlock}
        <ul class="clean-list">
${bulletsBlock}
        </ul>
      </div>`;
}).join('\n')}
    </div>`;

  const expList = Array.isArray(data.experience) ? data.experience : [];
  const expHtml = expList.length
    ? `
    <div class="section exp-block">
      ${sectionTitleHtml(mode, expTitle, 'Experience')}
${expList.map(exp => {
  const bullets = (exp.bullets || []).map(b => `        <li>${renderBody(b)}</li>`).join('\n');
  return `      <div class="item-header">
        <div class="item-title">${escapeHtml(exp.org)}</div>
        <div class="item-meta">${escapeHtml(exp.period || '')}</div>
      </div>
      <${skillListTag} class="${skillListClass}">
${bullets}
      </${skillListTag}>`;
}).join('\n')}
    </div>`
    : '';

  const edu = data.education;
  const eduTitleLeft = [edu.school, edu.major, edu.degree].filter(Boolean).map(escapeHtml).join(' ｜ ');
  const coursesHtml = edu.courses
    ? `\n      <div class="edu-detail">主修课程：${renderBody(edu.courses)}</div>`
    : '';
  const honorsHtml = edu.honors
    ? `\n      <div class="edu-detail">荣誉与资质：${renderBody(edu.honors)}</div>`
    : '';

  const eduHeadingZh = edu.honors ? '教育背景与荣誉资质' : '教育背景';
  const eduHeadingEn = edu.honors ? 'Education & Certifications' : 'Education';

  const eduHtml = `
    <div class="section edu-block">
      ${sectionTitleHtml(mode, eduHeadingZh, eduHeadingEn)}
      <div class="edu-line">
        <span>${eduTitleLeft}</span>
        <span class="edu-period">${escapeHtml(edu.period || '')}</span>
      </div>${coursesHtml}${honorsHtml}
    </div>`;

  const selfList = Array.isArray(data.selfEvaluation) ? data.selfEvaluation : [];
  const selfHtml = (includeSelf && selfList.length)
    ? `
    <div class="section exp-block">
      ${sectionTitleHtml(mode, '自我评价', 'Self-evaluation')}
      <${skillListTag} class="${skillListClass}">
${selfList.map(item => {
  const prefix = item.label && String(item.label).trim() ? `${escapeHtml(String(item.label).trim())}：` : '';
  return `        <li>${prefix}${renderBody(item.detail)}</li>`;
}).join('\n')}
      </${skillListTag}>
    </div>`
    : '';

  const openDiv = interactive
    ? `<div class="cv-page" id="cvRoot" contenteditable="true" spellcheck="false">`
    : `<div class="cv-page">`;

  const bodyBlocks = [headerBlock, summaryHtml];
  if (eduPos === 'top') bodyBlocks.push(eduHtml);
  bodyBlocks.push(skillsHtml);
  if (expPos === 'top') {
    bodyBlocks.push(expHtml, projectsHtml);
  } else {
    bodyBlocks.push(projectsHtml, expHtml);
  }
  if (eduPos !== 'top') bodyBlocks.push(eduHtml);
  bodyBlocks.push(selfHtml);

  return `${openDiv}
${bodyBlocks.filter(Boolean).join('\n')}
  </div>`;
}

export function buildPureHtml(data, modeOverride, baseDir = null, customCssOverride = null) {
  const mode = resolveMode(data, modeOverride);
  const customCss = resolveCustomCss(data, baseDir, customCssOverride);
  const title = escapeHtml(data.outputFileName || `${data.name}-简历`);
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>${buildCoreCss(mode, data.theme, customCss)}</style>
</head>
<body>
  ${buildCvBodyHtml(data, mode, false, baseDir)}
</body>
</html>
`;
}

function renderEditorShell({
  baseName,
  mode,
  coreCss,
  interactiveBodyHtml,
  defaultFontPt,
  defaultLineHeight,
  hasPhotoControls,
  showPhotoInit,
  padVerticalMm,
  printableHeightMm,
  wrapped = false,
}) {
  const safeBaseName = escapeHtml(baseName);
  const storageKey = `cn_resume_draft_${mode}_${Buffer.from(safeBaseName).toString('hex').slice(0, 10)}`;
  const modeLabel = wrapped
    ? `自定义模板编辑 · ${mode === 'bigtech-us' ? '大厂1页标准' : '直聘2-3页标准'}`
    : (mode === 'bigtech-us' ? '模式2·硅谷大厂1页版' : '模式1·直聘高密度版');
  const linePresets = mode === 'bigtech-us' ? [1.28, 1.35, 1.42] : [1.42, 1.52, 1.6];

  const photoControls = hasPhotoControls
    ? `<input type="file" id="photoInput" accept="image/*" style="display: none;">
      <button type="button" class="ed-btn" id="btnPhoto">📷 替换证件照</button>
      <button type="button" class="ed-btn" id="btnTogglePhoto">${showPhotoInit ? '🖼️ 隐藏证件照位' : '🖼️ 显示证件照位'}</button>`
    : '';

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>${safeBaseName}（浏览器直接编辑版）</title>
  <style id="cv-core-style">${coreCss}</style>
  <style id="editor-ui-style">
    .editor-bar {
      position: sticky;
      top: 0;
      z-index: 999;
      background: #18181b;
      color: #f4f4f5;
      padding: 10px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
      font-size: 12.5px;
    }

    .editor-status {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .editor-hint {
      color: #d4d4d8;
      font-size: 12px;
    }

    .page-badge {
      display: inline-flex;
      align-items: center;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      background: #166534;
      color: #dcfce7;
      border: 1px solid #22c55e;
    }

    .page-badge.warn {
      background: #854d0e;
      color: #fef9c3;
      border-color: #eab308;
    }

    .page-badge.danger {
      background: #991b1b;
      color: #fee2e2;
      border-color: #ef4444;
    }

    .save-status {
      font-size: 11.5px;
      color: #a1a1aa;
      white-space: nowrap;
    }

    .save-status.saved {
      color: #86efac;
    }

    .save-status.warn {
      color: #fde047;
    }

    .editor-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .ed-btn {
      border: 1px solid #3f3f46;
      background: #27272a;
      color: #ffffff;
      padding: 5px 10px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 12px;
      font-family: inherit;
    }

    .ed-btn:hover {
      background: #3f3f46;
    }

    .ed-btn.primary {
      background: #2563eb;
      border-color: #2563eb;
      font-weight: 600;
    }

    .ed-btn.primary:hover {
      background: #1d4ed8;
    }

    .font-readout {
      color: #a1a1aa;
      font-size: 12px;
      min-width: 38px;
      text-align: center;
    }

    .editor-stage {
      position: relative;
      width: 210mm;
      margin: 16px auto 36px;
    }

    .editor-stage .cv-page {
      margin: 0;
    }

    .page-guides {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 10;
    }

    .page-break-line {
      position: absolute;
      left: -8px;
      right: -8px;
      border-top: 2px dashed #ef4444;
      display: flex;
      justify-content: center;
    }

    .page-break-label {
      transform: translateY(-50%);
      background: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fca5a5;
      border-radius: 999px;
      padding: 1px 10px;
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
    }

    .cv-page[contenteditable="true"]:focus {
      outline: 2px dashed #60a5fa;
      outline-offset: 4px;
    }

    .cv-photo-slot, .cv-photo, [data-photo-slot] {
      cursor: pointer;
    }

    @media print {
      .editor-bar, .page-guides, #mmRuler {
        display: none !important;
      }
      .editor-stage {
        width: auto;
        margin: 0;
      }
      .cv-page[contenteditable="true"]:focus {
        outline: none;
      }
    }
  </style>
</head>
<body>
  <div id="mmRuler" style="width: 100mm; height: 0; visibility: hidden; position: fixed; left: -9999px;"></div>
  <div class="editor-bar">
    <div class="editor-status">
      <span class="page-badge" id="pageBadge">正在测算 A4 分页...</span>
      <span class="save-status" id="saveStatus">💾 自动缓存就绪</span>
      <span class="editor-hint">[${modeLabel}] 点文字即改（纯文本粘贴）；打印将自动生成<strong>多页标准 A4 PDF</strong>（非长截图）。</span>
    </div>
    <div class="editor-actions">
      ${photoControls}
      <button type="button" class="ed-btn" id="btnFontDec" title="缩小正文字号">A-</button>
      <span class="font-readout" id="fontReadout">${defaultFontPt.toFixed(1)}pt</span>
      <button type="button" class="ed-btn" id="btnFontInc" title="放大正文字号">A+</button>
      <button type="button" class="ed-btn" id="btnLineHeight" title="切换正文行距（紧/标/舒）">行距:${defaultLineHeight.toFixed(2)}</button>
      <button type="button" class="ed-btn" id="btnSave">💾 暂存</button>
      <button type="button" class="ed-btn" id="btnExportHtml">⬇️ 导出纯净ATS版HTML</button>
      <button type="button" class="ed-btn primary" id="btnPrint" title="打印弹窗请选择：另存为 PDF / A4 / 取消勾选页眉页脚 / 勾选背景图形">🖨️ 导出 A4 PDF</button>
      <button type="button" class="ed-btn" id="btnReset">↺ 恢复初稿</button>
    </div>
  </div>

  <div class="editor-stage" id="editorStage">
    <div class="page-guides" id="pageGuides" aria-hidden="true"></div>
    ${interactiveBodyHtml}
  </div>

  <script>
    (function () {
      const MODE = '${mode}';
      const STORAGE_KEY = '${storageKey}';
      const FONT_KEY = STORAGE_KEY + '_fontPt';
      const LINE_KEY = STORAGE_KEY + '_lineHeight';
      const TIME_KEY = STORAGE_KEY + '_updatedAt';
      const IDB_NAME = 'cn_resume_craft_db';
      const IDB_STORE = 'drafts';
      const PRINTABLE_MM = ${printableHeightMm};
      const PAD_V_MM = ${padVerticalMm};
      const DEFAULT_FONT_PT = ${defaultFontPt};
      const DEFAULT_LINE_HEIGHT = ${defaultLineHeight};
      const LINE_PRESETS = ${JSON.stringify(linePresets)};

      const cvRoot = document.getElementById('cvRoot');
      const pageGuides = document.getElementById('pageGuides');
      const pageBadge = document.getElementById('pageBadge');
      const saveStatus = document.getElementById('saveStatus');
      const mmRuler = document.getElementById('mmRuler');
      const coreStyle = document.getElementById('cv-core-style');
      const photoInput = document.getElementById('photoInput');
      const btnPhoto = document.getElementById('btnPhoto');
      const btnTogglePhoto = document.getElementById('btnTogglePhoto');
      const btnFontDec = document.getElementById('btnFontDec');
      const btnFontInc = document.getElementById('btnFontInc');
      const fontReadout = document.getElementById('fontReadout');
      const btnLineHeight = document.getElementById('btnLineHeight');
      const btnSave = document.getElementById('btnSave');
      const btnExportHtml = document.getElementById('btnExportHtml');
      const btnPrint = document.getElementById('btnPrint');
      const btnReset = document.getElementById('btnReset');

      let currentFontPt = DEFAULT_FONT_PT;
      let currentLineHeight = DEFAULT_LINE_HEIGHT;
      let cachedPhotoHtml = '<div class="cv-photo-slot" id="photoSlot" contenteditable="false" title="点击或用上方按钮替换证件照">一寸证件照<br>点击替换</div>';

      function formatClock(ts) {
        const d = new Date(ts || Date.now());
        const pad = function (n) { return n < 10 ? '0' + n : String(n); };
        return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
      }

      function setSaveStatus(text, state) {
        if (!saveStatus) return;
        saveStatus.textContent = text;
        saveStatus.className = 'save-status' + (state ? ' ' + state : '');
      }

      function openDraftDb() {
        return new Promise(function (resolve, reject) {
          if (typeof indexedDB === 'undefined') {
            reject(new Error('IndexedDB unavailable'));
            return;
          }
          try {
            const req = indexedDB.open(IDB_NAME, 1);
            req.onupgradeneeded = function (ev) {
              const db = ev.target.result;
              if (!db.objectStoreNames.contains(IDB_STORE)) {
                db.createObjectStore(IDB_STORE);
              }
            };
            req.onsuccess = function () { resolve(req.result); };
            req.onerror = function () { reject(req.error || new Error('IDB open error')); };
          } catch (err) {
            reject(err);
          }
        });
      }

      function saveDraftToIdb(key, payload) {
        return openDraftDb().then(function (db) {
          return new Promise(function (resolve, reject) {
            try {
              const tx = db.transaction(IDB_STORE, 'readwrite');
              tx.objectStore(IDB_STORE).put(payload, key);
              tx.oncomplete = function () { db.close(); resolve(true); };
              tx.onerror = function () { db.close(); reject(tx.error || new Error('IDB write error')); };
            } catch (err) {
              db.close();
              reject(err);
            }
          });
        });
      }

      function loadDraftFromIdb(key) {
        return openDraftDb().then(function (db) {
          return new Promise(function (resolve, reject) {
            try {
              const tx = db.transaction(IDB_STORE, 'readonly');
              const req = tx.objectStore(IDB_STORE).get(key);
              req.onsuccess = function () { db.close(); resolve(req.result || null); };
              req.onerror = function () { db.close(); reject(req.error || new Error('IDB read error')); };
            } catch (err) {
              db.close();
              reject(err);
            }
          });
        }).catch(function () { return null; });
      }

      function deleteDraftFromIdb(key) {
        return openDraftDb().then(function (db) {
          return new Promise(function (resolve) {
            try {
              const tx = db.transaction(IDB_STORE, 'readwrite');
              tx.objectStore(IDB_STORE).delete(key);
              tx.oncomplete = function () { db.close(); resolve(); };
              tx.onerror = function () { db.close(); resolve(); };
            } catch (_e) {
              db.close();
              resolve();
            }
          });
        }).catch(function () {});
      }

      function persistDraft(_reason) {
        const now = Date.now();
        const payload = {
          html: cvRoot.innerHTML,
          fontPt: currentFontPt,
          lineHeight: currentLineHeight,
          updatedAt: now,
        };
        let lsOk = false;
        try {
          localStorage.setItem(STORAGE_KEY, payload.html);
          localStorage.setItem(FONT_KEY, String(currentFontPt));
          localStorage.setItem(LINE_KEY, String(currentLineHeight));
          localStorage.setItem(TIME_KEY, String(now));
          lsOk = true;
        } catch (_e) {
          lsOk = false;
        }
        saveDraftToIdb(STORAGE_KEY, payload)
          .then(function () {
            if (lsOk) {
              setSaveStatus('✅ 已自动保存 ' + formatClock(now), 'saved');
            } else {
              setSaveStatus('✅ 已自动保存(大容量缓存) ' + formatClock(now), 'saved');
            }
          })
          .catch(function () {
            if (lsOk) {
              setSaveStatus('✅ 已自动保存 ' + formatClock(now), 'saved');
            } else {
              setSaveStatus('⚠️ 浏览器本地缓存受限，请及时点「导出纯净ATS版HTML」', 'warn');
            }
          });
      }

      function compressPhotoDataUrl(rawDataUrl, callback) {
        try {
          const probe = new Image();
          probe.onload = function () {
            try {
              const maxW = 480;
              const scale = probe.width > maxW ? (maxW / probe.width) : 1;
              const targetW = Math.max(1, Math.round(probe.width * scale));
              const targetH = Math.max(1, Math.round(probe.height * scale));
              const canvas = document.createElement('canvas');
              canvas.width = targetW;
              canvas.height = targetH;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                callback(rawDataUrl);
                return;
              }
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, targetW, targetH);
              ctx.drawImage(probe, 0, 0, targetW, targetH);
              const compressed = canvas.toDataURL('image/jpeg', 0.88);
              callback(compressed && compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
            } catch (_err) {
              callback(rawDataUrl);
            }
          };
          probe.onerror = function () { callback(rawDataUrl); };
          probe.src = rawDataUrl;
        } catch (_e) {
          callback(rawDataUrl);
        }
      }

      function syncLineHeightLabel() {
        if (!btnLineHeight) return;
        const labels = ['紧', '标', '舒'];
        let tag = '';
        for (let i = 0; i < LINE_PRESETS.length; i++) {
          if (Math.abs(LINE_PRESETS[i] - currentLineHeight) < 0.03) {
            tag = labels[i] + ' ';
            break;
          }
        }
        btnLineHeight.textContent = '行距:' + tag + currentLineHeight.toFixed(2);
      }

      function upsertTypographyOverrides() {
        const START = '/* @editor-overrides */';
        const END = '/* /@editor-overrides */';
        let css = coreStyle.textContent;
        const sIdx = css.indexOf(START);
        if (sIdx !== -1) {
          const eIdx = css.indexOf(END, sIdx);
          css = eIdx !== -1
            ? (css.slice(0, sIdx).trimEnd() + css.slice(eIdx + END.length))
            : css.slice(0, sIdx).trimEnd();
        }
        const block = '\\n' + START + '\\nhtml, body, .cv-page { font-size: ' + currentFontPt + 'pt; line-height: ' + currentLineHeight + '; }\\n' + END;
        coreStyle.textContent = css + block;
      }

      function applyFontSize(pt, persist) {
        currentFontPt = Math.round(pt * 10) / 10;
        upsertTypographyOverrides();
        fontReadout.textContent = currentFontPt.toFixed(1) + 'pt';
        if (persist) {
          persistDraft('font');
        }
        updatePaginationGuides();
      }

      function applyLineHeight(lh, persist) {
        currentLineHeight = Math.round(lh * 100) / 100;
        upsertTypographyOverrides();
        syncLineHeightLabel();
        if (persist) {
          persistDraft('lineHeight');
        }
        updatePaginationGuides();
      }

      function collectAtomicPrintBlocks() {
        const units = [];
        const children = Array.from(cvRoot.children);
        for (let i = 0; i < children.length; i++) {
          const el = children[i];
          const isSection = (el.classList && el.classList.contains('section')) || el.tagName === 'SECTION';
          if (!isSection) {
            units.push({ startEl: el, endEl: el });
            continue;
          }
          if (el.classList && (el.classList.contains('exp-block') || el.classList.contains('edu-block'))) {
            units.push({ startEl: el, endEl: el });
            continue;
          }
          const titleEl = el.querySelector('.section-title, h2, h3');
          const cards = Array.from(el.querySelectorAll('.project-card, article'));
          if (cards.length > 0) {
            units.push({ startEl: titleEl || cards[0], endEl: cards[0] });
            for (let j = 1; j < cards.length; j++) {
              units.push({ startEl: cards[j], endEl: cards[j] });
            }
            continue;
          }
          const listItems = Array.from(el.querySelectorAll('ul > li, ol > li'));
          if (listItems.length > 0) {
            units.push({ startEl: titleEl || listItems[0], endEl: listItems[0] });
            for (let j = 1; j < listItems.length; j++) {
              units.push({ startEl: listItems[j], endEl: listItems[j] });
            }
            continue;
          }
          units.push({ startEl: el, endEl: el });
        }
        return units;
      }

      function updatePaginationGuides() {
        const rulerWidth = mmRuler.getBoundingClientRect().width;
        if (!rulerWidth) return;
        const pxPerMm = rulerWidth / 100;
        const printablePx = PRINTABLE_MM * pxPerMm;
        const pageLimit = printablePx * 0.985;
        const padTopPx = PAD_V_MM * pxPerMm;
        const cvTop = cvRoot.getBoundingClientRect().top + padTopPx;

        const units = collectAtomicPrintBlocks();
        let curPage = 1;
        let curY = 0;
        let prevBottom = 0;
        const breakTops = [];

        for (let i = 0; i < units.length; i++) {
          const u = units[i];
          const rectStart = u.startEl.getBoundingClientRect();
          const rectEnd = u.endEl.getBoundingClientRect();
          const blockTop = rectStart.top - cvTop;
          const blockH = Math.max(1, rectEnd.bottom - rectStart.top);
          const gap = prevBottom > 0 ? Math.max(0, blockTop - prevBottom) : Math.max(0, blockTop);

          if (curY > 0 && curY + gap + blockH > pageLimit) {
            breakTops.push(Math.round(padTopPx + blockTop - Math.min(4, gap / 2)));
            curPage++;
            curY = blockH;
          } else {
            curY += gap + blockH;
          }
          prevBottom = rectEnd.bottom - cvTop;
        }

        const estPages = Math.max(1, curPage);
        const lastFill = Math.min(100, Math.max(1, Math.round((curY / pageLimit) * 100)));

        pageGuides.innerHTML = '';
        for (let p = 0; p < breakTops.length; p++) {
          const line = document.createElement('div');
          line.className = 'page-break-line';
          line.style.top = breakTops[p] + 'px';
          const label = document.createElement('span');
          label.className = 'page-break-label';
          label.textContent = '第 ' + (p + 1) + ' 页底 / 第 ' + (p + 2) + ' 页顶（防截断分页线）';
          line.appendChild(label);
          pageGuides.appendChild(line);
        }

        pageBadge.className = 'page-badge';
        if (MODE === 'bigtech-us') {
          if (estPages === 1 && lastFill < 94) {
            pageBadge.textContent = '预计 1 页 A4（填充 ' + lastFill + '% · 符合大厂1页标准）';
          } else if (estPages === 1) {
            pageBadge.className = 'page-badge warn';
            pageBadge.textContent = '预计 1 页 A4（填充 ' + lastFill + '%，逼近临界建议点 A- 留余量）';
          } else {
            pageBadge.className = 'page-badge danger';
            pageBadge.textContent = '⚠️ 预计 ' + estPages + ' 页（大厂版建议点 A- 缩至 1 页）';
          }
        } else {
          if (estPages >= 2 && estPages <= 3 && lastFill >= 55 && !(estPages === 3 && lastFill >= 92)) {
            pageBadge.textContent = '预计 ' + estPages + ' 页 A4（末页填充 ' + lastFill + '%）';
          } else if (estPages === 3 && lastFill >= 92) {
            pageBadge.className = 'page-badge warn';
            pageBadge.textContent = '预计 3 页 A4（末页 ' + lastFill + '%，逼近分页临界建议点 A- 留 5% 余量）';
          } else if (estPages > 3) {
            pageBadge.className = 'page-badge danger';
            pageBadge.textContent = '⚠️ 预计 ' + estPages + ' 页（建议点 A- 微缩至 2-3 页）';
          } else {
            pageBadge.className = 'page-badge warn';
            pageBadge.textContent = '预计 ' + estPages + ' 页 A4（末页仅 ' + lastFill + '%，可点 A-/A+ 或行距调满）';
          }
        }
      }

      let saved = null;
      let savedFont = NaN;
      let savedLine = NaN;
      let lsUpdatedAt = 0;
      try {
        saved = localStorage.getItem(STORAGE_KEY);
        savedFont = parseFloat(localStorage.getItem(FONT_KEY) || '');
        savedLine = parseFloat(localStorage.getItem(LINE_KEY) || '');
        lsUpdatedAt = parseInt(localStorage.getItem(TIME_KEY) || '0', 10) || 0;
      } catch (_e) {}

      if (saved) {
        cvRoot.innerHTML = saved;
        if (lsUpdatedAt) {
          setSaveStatus('✅ 已恢复上次缓存 ' + formatClock(lsUpdatedAt), 'saved');
        }
      }

      if (Number.isFinite(savedFont) && savedFont >= 7.6 && savedFont <= 11.2) {
        currentFontPt = Math.round(savedFont * 10) / 10;
      }
      if (Number.isFinite(savedLine) && savedLine >= 1.2 && savedLine <= 1.8) {
        currentLineHeight = Math.round(savedLine * 100) / 100;
      }
      fontReadout.textContent = currentFontPt.toFixed(1) + 'pt';
      syncLineHeightLabel();
      if ((Number.isFinite(savedFont) && savedFont >= 7.6) || (Number.isFinite(savedLine) && savedLine >= 1.2)) {
        upsertTypographyOverrides();
      }

      loadDraftFromIdb(STORAGE_KEY).then(function (rec) {
        if (!rec || typeof rec.html !== 'string' || !rec.html) return;
        const idbUpdatedAt = Number(rec.updatedAt) || 0;
        if (!saved || idbUpdatedAt > lsUpdatedAt) {
          cvRoot.innerHTML = rec.html;
          if (Number.isFinite(rec.fontPt) && rec.fontPt >= 7.6 && rec.fontPt <= 11.2) {
            currentFontPt = Math.round(rec.fontPt * 10) / 10;
          }
          if (Number.isFinite(rec.lineHeight) && rec.lineHeight >= 1.2 && rec.lineHeight <= 1.8) {
            currentLineHeight = Math.round(rec.lineHeight * 100) / 100;
          }
          fontReadout.textContent = currentFontPt.toFixed(1) + 'pt';
          syncLineHeightLabel();
          upsertTypographyOverrides();
          bindPhotoClick();
          updatePaginationGuides();
          setSaveStatus('✅ 已恢复上次缓存 ' + formatClock(idbUpdatedAt || Date.now()), 'saved');
        }
      });

      function findPhotoEl() {
        return cvRoot.querySelector('#photoSlot, .cv-photo, .cv-photo-slot, [data-photo-slot]');
      }

      function findPhotoContainer() {
        return cvRoot.querySelector('.contact-section, .info-grid, header, .header') || cvRoot;
      }

      function syncPhotoToggleLabel() {
        if (!btnTogglePhoto) return;
        const present = Boolean(findPhotoEl());
        btnTogglePhoto.textContent = present ? '🖼️ 隐藏证件照位' : '🖼️ 显示证件照位';
      }

      function bindPhotoClick() {
        if (!photoInput) return;
        const target = findPhotoEl();
        if (target) {
          cachedPhotoHtml = target.outerHTML;
          target.addEventListener('click', function () {
            photoInput.click();
          });
        }
        syncPhotoToggleLabel();
      }
      bindPhotoClick();

      // Prevent clicking tel:/mailto: links from interrupting live text editing
      cvRoot.addEventListener('click', function (e) {
        const anchor = e.target && e.target.closest ? e.target.closest('a') : null;
        if (anchor) {
          e.preventDefault();
        }
      });

      // Force plain-text paste so external Word/WeChat formatting never breaks typography
      cvRoot.addEventListener('paste', function (e) {
        e.preventDefault();
        const plain = (e.clipboardData || window.clipboardData).getData('text/plain');
        if (plain && document.execCommand) {
          document.execCommand('insertText', false, plain);
        }
      });

      if (btnPhoto && photoInput) {
        btnPhoto.addEventListener('click', function () {
          photoInput.click();
        });

        photoInput.addEventListener('change', function (e) {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = function (ev) {
            compressPhotoDataUrl(ev.target.result, function (finalDataUrl) {
              let oldEl = findPhotoEl();
              if (!oldEl) {
                const container = findPhotoContainer();
                const slot = document.createElement('div');
                container.appendChild(slot);
                oldEl = slot;
              }
              const img = document.createElement('img');
              img.className = 'cv-photo';
              img.id = 'photoSlot';
              img.setAttribute('contenteditable', 'false');
              img.alt = '一寸证件照';
              img.src = finalDataUrl;
              oldEl.replaceWith(img);
              bindPhotoClick();
              persistDraft('photo');
              updatePaginationGuides();
            });
          };
          reader.readAsDataURL(file);
        });
      }

      if (btnTogglePhoto) {
        btnTogglePhoto.addEventListener('click', function () {
          const existing = findPhotoEl();
          if (existing) {
            cachedPhotoHtml = existing.outerHTML;
            existing.remove();
          } else {
            const container = findPhotoContainer();
            container.insertAdjacentHTML('beforeend', cachedPhotoHtml);
            bindPhotoClick();
          }
          syncPhotoToggleLabel();
          persistDraft('togglePhoto');
          updatePaginationGuides();
        });
      }

      btnFontDec.addEventListener('click', function () {
        if (currentFontPt > 7.6) applyFontSize(currentFontPt - 0.2, true);
      });

      btnFontInc.addEventListener('click', function () {
        if (currentFontPt < 11.2) applyFontSize(currentFontPt + 0.2, true);
      });

      if (btnLineHeight) {
        btnLineHeight.addEventListener('click', function () {
          let idx = 0;
          for (let i = 0; i < LINE_PRESETS.length; i++) {
            if (Math.abs(LINE_PRESETS[i] - currentLineHeight) < 0.03) {
              idx = (i + 1) % LINE_PRESETS.length;
              break;
            }
          }
          applyLineHeight(LINE_PRESETS[idx], true);
        });
      }

      cvRoot.addEventListener('input', function () {
        persistDraft('input');
        updatePaginationGuides();
      });

      btnSave.addEventListener('click', function () {
        persistDraft('manual');
        btnSave.textContent = '✅ 已暂存';
        setTimeout(function () { btnSave.textContent = '💾 暂存'; }, 1500);
      });

      btnPrint.addEventListener('click', function () {
        window.print();
      });

      btnExportHtml.addEventListener('click', function () {
        const clone = cvRoot.cloneNode(true);
        clone.removeAttribute('contenteditable');
        clone.removeAttribute('spellcheck');
        clone.removeAttribute('id');
        clone.querySelectorAll('[contenteditable]').forEach(function (el) {
          el.removeAttribute('contenteditable');
        });
        const photoEl = clone.querySelector('#photoSlot, .cv-photo, .cv-photo-slot, [data-photo-slot]');
        if (photoEl) {
          if (photoEl.id === 'photoSlot') photoEl.removeAttribute('id');
          photoEl.removeAttribute('title');
          if (photoEl.classList.contains('cv-photo-slot') && photoEl.textContent.indexOf('点击替换') !== -1) {
            photoEl.innerHTML = '一寸证件照<br>替换区';
          }
        }
        const coreCss = coreStyle.textContent;
        const cleanHtml = '<!DOCTYPE html>\\n<html lang="zh-CN">\\n<head>\\n  <meta charset="UTF-8">\\n  <title>${safeBaseName}</title>\\n  <style>' +
          coreCss +
          '</' + 'style>\\n</' + 'head>\\n<body>\\n' +
          clone.outerHTML +
          '\\n</' + 'body>\\n</html>\\n';
        const blob = new Blob([cleanHtml], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = '${safeBaseName}.html';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });

      btnReset.addEventListener('click', function () {
        const ok = window.confirm(
          '⚠️ 确认恢复初稿？\\n\\n此操作将清空你在浏览器中手动修改的所有文字、上传的证件照、字号与行距设置，且无法撤销！\\n建议先点击「⬇️ 导出纯净ATS版HTML」留档后再重置。'
        );
        if (!ok) return;
        try {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(FONT_KEY);
          localStorage.removeItem(LINE_KEY);
          localStorage.removeItem(TIME_KEY);
        } catch (_e) {}
        deleteDraftFromIdb(STORAGE_KEY).finally(function () {
          location.reload();
        });
      });

      window.addEventListener('beforeunload', function () {
        persistDraft('beforeunload');
      });
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') {
          persistDraft('hidden');
        }
      });

      window.addEventListener('resize', updatePaginationGuides);
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(updatePaginationGuides);
      }
      setTimeout(updatePaginationGuides, 80);
    })();
  </script>
</body>
</html>
`;
}

export function buildInteractiveHtml(data, modeOverride, baseDir = null, customCssOverride = null) {
  const mode = resolveMode(data, modeOverride);
  const customCss = resolveCustomCss(data, baseDir, customCssOverride);
  const baseName = data.outputFileName || `${data.name}-简历`;
  const defaultFontPt = Number(data?.theme?.fontSizePt) > 0
    ? Number(data.theme.fontSizePt)
    : (mode === 'bigtech-us' ? 8.7 : 9.5);
  const defaultLineHeight = Number(data?.theme?.lineHeight) > 0
    ? Number(data.theme.lineHeight)
    : (mode === 'bigtech-us' ? 1.35 : 1.52);
  const hasPhotoControls = mode !== 'bigtech-us';
  const showPhotoInit = hasPhotoControls && data?.theme?.showPhoto !== false;
  const padVerticalMm = mode === 'bigtech-us' ? 9 : 12;
  const printableHeightMm = mode === 'bigtech-us' ? 279 : 273;

  return renderEditorShell({
    baseName,
    mode,
    coreCss: buildCoreCss(mode, data.theme, customCss),
    interactiveBodyHtml: buildCvBodyHtml(data, mode, true, baseDir),
    defaultFontPt,
    defaultLineHeight,
    hasPhotoControls,
    showPhotoInit,
    padVerticalMm,
    printableHeightMm,
    wrapped: false,
  });
}

export function wrapPureHtmlToInteractive(pureHtml, options = {}) {
  const mode = resolveMode({ theme: { mode: options.mode || 'boss-cn' } }, options.mode);
  const titleMatch = pureHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const baseName = (options.baseName || (titleMatch ? titleMatch[1].trim() : '') || '个人简历')
    .replace(/[\\/:*?"<>|]/g, '_');

  let coreCss = [...pureHtml.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)]
    .map(m => m[1])
    .join('\n')
    .trim();
  if (!coreCss) {
    coreCss = buildCoreCss(mode, {}, '');
  } else if (!/\.cv-page\b/i.test(coreCss)) {
    coreCss = `.cv-page { width: 210mm; margin: 16px auto; padding: 12mm 14mm; background: #ffffff; box-shadow: 0 2px 14px rgba(0, 0, 0, 0.08); }\n${coreCss}`;
  }

  const bodyMatch = pureHtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  let bodyInner = (bodyMatch ? bodyMatch[1] : pureHtml)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi, '')
    .trim();

  const cvPageOpenRe = /<div\b([^>]*\bclass\s*=\s*(?:"[^"]*\bcv-page\b[^"]*"|'[^']*\bcv-page\b[^']*')[^>]*)>/i;
  if (cvPageOpenRe.test(bodyInner)) {
    bodyInner = bodyInner.replace(cvPageOpenRe, (_full, attrs) => {
      const cleanedAttrs = attrs
        .replace(/\s+id\s*=\s*(?:"cvRoot"|'cvRoot')/gi, '')
        .replace(/\s+contenteditable\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
        .replace(/\s+spellcheck\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
      return `<div${cleanedAttrs} id="cvRoot" contenteditable="true" spellcheck="false">`;
    });
  } else {
    bodyInner = `<div class="cv-page" id="cvRoot" contenteditable="true" spellcheck="false">\n${bodyInner}\n  </div>`;
  }

  const fontMatch = coreCss.match(/font-size\s*:\s*([\d.]+)pt/i);
  const lineMatch = coreCss.match(/line-height\s*:\s*([\d.]+)/i);
  const pageMarginMatch = coreCss.match(/@page\s*\{[\s\S]*?margin\s*:\s*([\d.]+)mm/i);
  const defaultFontPt = fontMatch ? Number(fontMatch[1]) : (mode === 'bigtech-us' ? 8.7 : 9.5);
  const defaultLineHeight = lineMatch ? Number(lineMatch[1]) : (mode === 'bigtech-us' ? 1.35 : 1.52);
  const padVerticalMm = pageMarginMatch ? Number(pageMarginMatch[1]) : (mode === 'bigtech-us' ? 9 : 12);
  const printableHeightMm = Math.max(200, Math.round(297 - padVerticalMm * 2 - 2));
  const hasPhotoControls = mode !== 'bigtech-us';
  const showPhotoInit = hasPhotoControls && /(?:id\s*=\s*["']?photoSlot|\bcv-photo(?:-slot)?\b|data-photo-slot)/i.test(bodyInner);

  return renderEditorShell({
    baseName,
    mode,
    coreCss,
    interactiveBodyHtml: bodyInner,
    defaultFontPt: Number.isFinite(defaultFontPt) && defaultFontPt > 0 ? defaultFontPt : 9.5,
    defaultLineHeight: Number.isFinite(defaultLineHeight) && defaultLineHeight > 0 ? defaultLineHeight : 1.52,
    hasPhotoControls,
    showPhotoInit,
    padVerticalMm,
    printableHeightMm,
    wrapped: true,
  });
}

export function wrapHtmlFile(inputHtmlPath, outDir = null, modeOverride = 'boss-cn') {
  const absInput = resolve(inputHtmlPath);
  if (!existsSync(absInput)) {
    throw new Error(`Input HTML file not found: ${absInput}`);
  }
  const pureHtml = readFileSync(absInput, 'utf8');
  const stem = basename(absInput, extname(absInput));
  const targetDir = outDir ? resolve(outDir) : dirname(absInput);
  mkdirSync(targetDir, { recursive: true });
  const editorPath = join(targetDir, `${stem}_浏览器直接改字版.html`);
  const wrappedHtml = wrapPureHtmlToInteractive(pureHtml, { baseName: stem, mode: modeOverride });
  writeFileSync(editorPath, wrappedHtml, 'utf8');
  return { purePath: absInput, editorPath, baseName: stem, mode: modeOverride, wrapped: true };
}

export function buildPlainText(data, modeOverride) {
  const mode = resolveMode(data, modeOverride);
  const c = data.contact;
  const expPos = data?.theme?.experiencePosition || 'bottom';
  const expTitle = data?.theme?.experienceTitle || (expPos === 'top' ? '工作经历' : '专业实践经历');
  const includeSelf = data?.theme?.includeSelfEvaluation !== undefined
    ? Boolean(data.theme.includeSelfEvaluation)
    : mode !== 'bigtech-us';
  const lines = [];
  lines.push(`# 方案 2：Canva / Word 逐块复制定稿文本（模式：${mode}）`);
  lines.push('# 说明：请直接按板块复制到模板文本框中；如使用 Canva，建议删除错位旧文本框后重排。');
  lines.push('');
  lines.push('====================================================================');
  lines.push('【顶部抬头 + 个人基本信息】');
  lines.push('====================================================================');
  lines.push(data.name);
  lines.push(data.targetRole);
  lines.push('');
  lines.push(`手机号码：${c.phone}`);
  lines.push(`邮箱：${c.email}`);
  if (c.school) lines.push(`毕业院校：${c.school}`);
  if (c.degree) lines.push(`专业学历：${c.degree}`);
  if (c.age) lines.push(`出生年月：${c.age}`);
  if (c.location) lines.push(`意向城市：${c.location}`);
  if (c.english) lines.push(`英语能力：${c.english}`);
  if (c.honors) lines.push(`荣誉资质：${c.honors}`);
  if (c.github) lines.push(`GitHub：${c.github}`);

  if (data.summary) {
    lines.push('');
    lines.push('[核心摘要 Summary]');
    lines.push(stripInlineMarkup(data.summary));
  }

  lines.push('');
  lines.push('====================================================================');
  lines.push('【专业技能 Skills】');
  lines.push('====================================================================');
  for (let idx = 0; idx < data.skills.length; idx++) {
    const s = data.skills[idx];
    const prefix = s.label && String(s.label).trim() ? `${String(s.label).trim()}：` : '';
    const bulletLead = mode === 'boss-cn' ? `${idx + 1}. ` : '• ';
    lines.push(`${bulletLead}${prefix}${stripInlineMarkup(s.detail)}`);
  }

  lines.push('');
  lines.push('====================================================================');
  lines.push('【项目经历 Projects】');
  lines.push('====================================================================');
  for (const p of data.projects) {
    lines.push('');
    lines.push(`${p.title}${p.techStack ? ` ｜ ${p.techStack}` : ''}`);
    if (p.intro) lines.push(`项目介绍：${stripInlineMarkup(p.intro)}`);
    for (const b of p.bullets || []) {
      lines.push(`• ${stripInlineMarkup(b)}`);
    }
  }

  if (Array.isArray(data.experience) && data.experience.length) {
    lines.push('');
    lines.push('====================================================================');
    lines.push(`【${expTitle} Experience】`);
    lines.push('====================================================================');
    for (const exp of data.experience) {
      lines.push(`${exp.org}${exp.period ? ` ｜ ${exp.period}` : ''}`);
      const expBullets = exp.bullets || [];
      for (let idx = 0; idx < expBullets.length; idx++) {
        const bulletLead = mode === 'boss-cn' ? `${idx + 1}. ` : '• ';
        lines.push(`${bulletLead}${stripInlineMarkup(expBullets[idx])}`);
      }
    }
  }

  const edu = data.education;
  lines.push('');
  lines.push('====================================================================');
  lines.push(`【${edu.honors ? '教育背景与荣誉资质 Education & Certifications' : '教育背景 Education'}】`);
  lines.push('====================================================================');
  lines.push([edu.school, edu.major, edu.degree, edu.period].filter(Boolean).join(' ｜ '));
  if (edu.courses) lines.push(`主修课程：${stripInlineMarkup(edu.courses)}`);
  if (edu.honors) lines.push(`荣誉与资质：${stripInlineMarkup(edu.honors)}`);

  if (includeSelf && Array.isArray(data.selfEvaluation) && data.selfEvaluation.length) {
    lines.push('');
    lines.push('====================================================================');
    lines.push('【自我评价 Self-evaluation】');
    lines.push('====================================================================');
    for (let idx = 0; idx < data.selfEvaluation.length; idx++) {
      const item = data.selfEvaluation[idx];
      const prefix = item.label && String(item.label).trim() ? `${String(item.label).trim()}：` : '';
      const bulletLead = mode === 'boss-cn' ? `${idx + 1}. ` : '• ';
      lines.push(`${bulletLead}${prefix}${stripInlineMarkup(item.detail)}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

export function buildAllFromFile(inputPath, outDir, modeOverride = null, customCssOverride = null) {
  const absInput = resolve(inputPath);
  if (!existsSync(absInput)) {
    throw new Error(`Input file not found: ${absInput}`);
  }
  const data = JSON.parse(readFileSync(absInput, 'utf8'));
  validateResumeData(data);
  const mode = resolveMode(data, modeOverride);

  const targetDir = outDir ? resolve(outDir) : dirname(absInput);
  mkdirSync(targetDir, { recursive: true });

  const baseDir = dirname(absInput);
  const baseName = (data.outputFileName || `${data.name}-简历`).replace(/[\\/:*?"<>|]/g, '_');
  const purePath = join(targetDir, `${baseName}.html`);
  const editorPath = join(targetDir, `${baseName}_浏览器直接改字版.html`);
  const textPath = join(targetDir, '方案2_逐块复制定稿文本.txt');

  writeFileSync(purePath, buildPureHtml(data, mode, baseDir, customCssOverride), 'utf8');
  writeFileSync(editorPath, buildInteractiveHtml(data, mode, baseDir, customCssOverride), 'utf8');
  writeFileSync(textPath, buildPlainText(data, mode), 'utf8');

  return { purePath, editorPath, textPath, baseName, mode };
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('-v') || args.includes('--version')) {
    const manifestPath = resolve(__dirname, '..', 'version.json');
    const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { name: 'cn-tech-resume-craft', version: '0.0.0' };
    console.log(`${manifest.name} v${manifest.version}`);
    process.exit(0);
  }
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    showHelp();
    process.exit(0);
  }
  let inputFile = null;
  let wrapHtmlPath = null;
  let outDir = null;
  let mode = null;
  let customCss = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out-dir' && args[i + 1]) {
      outDir = args[++i];
    } else if (args[i] === '--mode' && args[i + 1]) {
      mode = args[++i];
    } else if (args[i] === '--custom-css' && args[i + 1]) {
      customCss = args[++i];
    } else if (args[i] === '--wrap-html' && args[i + 1]) {
      wrapHtmlPath = args[++i];
    } else if (!args[i].startsWith('-')) {
      inputFile = args[i];
    }
  }
  if (wrapHtmlPath) {
    const res = wrapHtmlFile(wrapHtmlPath, outDir, mode || 'boss-cn');
    console.log(JSON.stringify({ ok: true, ...res }, null, 2));
    return;
  }
  if (!inputFile) {
    console.error('Error: missing <resume-data.json> or --wrap-html <custom.html> argument.');
    process.exit(1);
  }
  const res = buildAllFromFile(inputFile, outDir, mode, customCss);
  console.log(JSON.stringify({ ok: true, ...res }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
