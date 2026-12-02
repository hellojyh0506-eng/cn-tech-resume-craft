#!/usr/bin/env node

/**
 * build-resume.mjs — Zero-dependency dual-mode Chinese engineering resume builder.
 *
 * Modes:
 *   boss-cn (default)  — 2–3 page Boss Zhipin / industrial engineering high-density B&W style
 *   bigtech-us         — 1 page Silicon Valley / Big-Tech minimalist text-only style (Jake's Resume inspired)
 *
 * Emits 3 synced deliverables into --out-dir:
 *   1. <baseName>.html                  (pure ATS-100 static single-column HTML)
 *   2. <baseName>_浏览器直接改字版.html   (live Chrome editor with draft save & PDF print)
 *   3. 方案2_逐块复制定稿文本.txt         (plain text organized for manual Canva/Word pasting)
 *
 * Usage:
 *   node build-resume.mjs <resume-data.json> [--mode boss-cn|bigtech-us] [--out-dir <dir>]
 *   node build-resume.mjs --help
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const VALID_MODES = new Set(['boss-cn', 'bigtech-us']);

function showHelp() {
  console.log(`Usage: node build-resume.mjs <resume-data.json> [--mode boss-cn|bigtech-us] [--out-dir <dir>]

Options:
  --mode <mode>     boss-cn (default, 2-3p B&W high-density) or bigtech-us (1p Silicon Valley minimalist)
  --out-dir <dir>   Output directory (defaults to input JSON's directory)
  -h, --help        Show this help message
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

function renderInlineMarkup(raw) {
  const escaped = escapeHtml(raw);
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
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

function buildCoreCss(mode, theme = {}) {
  if (mode === 'bigtech-us') {
    const fontSizePt = Number(theme.fontSizePt) > 0 ? Number(theme.fontSizePt) : 8.7;
    const lineHeight = Number(theme.lineHeight) > 0 ? Number(theme.lineHeight) : 1.35;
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
      color: #111111;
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

    .bt-header {
      text-align: center;
      margin-bottom: 7px;
      padding-bottom: 5px;
      border-bottom: 1.5px solid #111111;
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
      color: #222222;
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
      color: #000000;
      border-bottom: 1.1px solid #111111;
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
      color: #444444;
      letter-spacing: 0.4px;
    }

    .summary-text {
      font-size: 99%;
      line-height: 1.38;
      color: #1a1a1a;
    }

    ul.clean-list {
      padding-left: 14px;
    }

    ul.clean-list li {
      margin-bottom: 2px;
      line-height: 1.35;
    }

    ul.clean-list li strong {
      color: #000000;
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
      gap: 8px;
      margin-bottom: 1.5px;
    }

    .item-title {
      font-size: 1.05em;
      font-weight: 700;
      color: #000000;
    }

    .item-meta {
      font-size: 94%;
      font-weight: 600;
      color: #333333;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .proj-sub {
      font-size: 98%;
      color: #222222;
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
      margin-bottom: 1.5px;
    }

    .edu-detail {
      font-size: 98%;
      color: #1f1f1f;
      margin-bottom: 1.5px;
    }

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
    }
    `;
  }

  const fontSizePt = Number(theme.fontSizePt) > 0 ? Number(theme.fontSizePt) : 9.4;
  const lineHeight = Number(theme.lineHeight) > 0 ? Number(theme.lineHeight) : 1.46;
  return `
    @page {
      size: A4;
      margin: 11mm 13mm;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    html, body {
      background: #f3f4f6;
      color: #1a1a1a;
      font-family: 'Source Han Sans SC', 'Noto Sans SC', 'Microsoft YaHei', 'PingFang SC', Arial, Helvetica, sans-serif;
      font-size: ${fontSizePt}pt;
      line-height: ${lineHeight};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .cv-page {
      width: 210mm;
      margin: 16px auto;
      padding: 11mm 13mm;
      background: #ffffff;
      box-shadow: 0 2px 14px rgba(0, 0, 0, 0.08);
    }

    .top-banner {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding-bottom: 7px;
      border-bottom: 2.5px solid #111111;
      margin-bottom: 11px;
    }

    .top-left {
      display: flex;
      align-items: baseline;
      gap: 14px;
      flex-wrap: wrap;
    }

    .cv-name {
      font-size: 2.2em;
      font-weight: 700;
      letter-spacing: 2px;
      color: #111111;
      line-height: 1.1;
    }

    .cv-role {
      font-size: 1.2em;
      font-weight: 700;
      color: #222222;
    }

    .top-mark {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 90%;
      color: #555555;
      letter-spacing: 0.5px;
    }

    .ring-group {
      display: flex;
      align-items: center;
    }

    .ring {
      width: 12px;
      height: 12px;
      border: 1.5px solid #333333;
      border-radius: 50%;
      margin-left: -4px;
    }

    .contact-section {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      margin-bottom: 10px;
    }

    .info-grid {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .info-row {
      display: flex;
      flex-wrap: wrap;
      gap: 18px;
      font-size: 98%;
    }

    .info-item {
      min-width: 215px;
      color: #1a1a1a;
    }

    .info-label {
      font-weight: 700;
      color: #111111;
    }

    .info-item a {
      color: #1a1a1a;
      text-decoration: none;
    }

    .cv-photo-slot {
      width: 24mm;
      height: 32mm;
      border: 1px solid #bdbdbd;
      background: #fafafa;
      display: flex;
      align-items: center;
      justify-content: center;
      text-align: center;
      font-size: 85%;
      color: #666666;
      line-height: 1.35;
      flex-shrink: 0;
    }

    .cv-photo {
      width: 24mm;
      height: 32mm;
      object-fit: cover;
      border: 1px solid #d0d0d0;
      display: block;
      flex-shrink: 0;
    }

    .section {
      margin-bottom: 9.5px;
    }

    .section-title {
      display: flex;
      align-items: flex-end;
      gap: 10px;
      border-bottom: 1.5px solid #111111;
      margin-bottom: 6.5px;
      break-after: avoid;
      page-break-after: avoid;
    }

    .sec-badge {
      display: inline-block;
      background: #111111;
      color: #ffffff;
      font-size: 1.08em;
      font-weight: 700;
      padding: 2.5px 18px 2.5px 9px;
      clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 100%, 0 100%);
      letter-spacing: 0.6px;
    }

    .sec-en {
      font-size: 91%;
      font-weight: 600;
      color: #444444;
      padding-bottom: 2px;
    }

    .summary-text {
      font-size: 98%;
      line-height: 1.5;
      color: #1f1f1f;
    }

    ul.clean-list {
      padding-left: 16px;
    }

    ul.clean-list li {
      margin-bottom: 3px;
      line-height: 1.45;
    }

    ul.clean-list li strong {
      color: #111111;
    }

    .project-card {
      margin-bottom: 8px;
      padding-bottom: 5.5px;
      border-bottom: 1px dashed #dddddd;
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
      gap: 10px;
      margin-bottom: 3px;
    }

    .item-title {
      font-size: 1.04em;
      font-weight: 700;
      color: #111111;
    }

    .item-meta {
      font-size: 92%;
      font-weight: 600;
      color: #333333;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .proj-sub {
      font-size: 95%;
      color: #333333;
      margin-bottom: 3px;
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
      margin-bottom: 3px;
    }

    .edu-detail {
      font-size: 96%;
      color: #222222;
      margin-bottom: 2.5px;
    }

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
    }
  `;
}

function sectionTitleHtml(mode, zh, en) {
  if (mode === 'bigtech-us') {
    return `<h2 class="section-title"><span>${escapeHtml(zh)}</span><span class="sec-en">${escapeHtml(en)}</span></h2>`;
  }
  return `<h2 class="section-title"><span class="sec-badge">${escapeHtml(zh)}</span><span class="sec-en">${escapeHtml(en)}</span></h2>`;
}

function buildContactRows(data) {
  const c = data.contact;
  const telDigits = String(c.phone).replace(/[^\d+]/g, '');
  const items = [
    `<div class="info-item"><span class="info-label">手机号码：</span><a href="tel:${escapeHtml(telDigits)}">${escapeHtml(c.phone)}</a></div>`,
    `<div class="info-item"><span class="info-label">邮箱：</span><a href="mailto:${escapeHtml(c.email)}">${escapeHtml(c.email)}</a></div>`,
  ];
  if (c.location) items.push(`<div class="info-item"><span class="info-label">意向城市：</span>${escapeHtml(c.location)}</div>`);
  if (c.english) items.push(`<div class="info-item"><span class="info-label">英语能力：</span>${escapeHtml(c.english)}</div>`);
  if (c.honors) items.push(`<div class="info-item"><span class="info-label">荣誉资质：</span>${escapeHtml(c.honors)}</div>`);
  if (c.github) items.push(`<div class="info-item"><span class="info-label">GitHub：</span><a href="${escapeHtml(c.github)}">${escapeHtml(c.github)}</a></div>`);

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

    <div class="contact-section">
      <div class="info-grid">
${buildContactRows(data)}
      </div>
      ${photoHtml}
    </div>`;
}

function buildCvBodyHtml(data, mode, interactive = false, baseDir = null) {
  const eduPos = data?.theme?.educationPosition || (mode === 'bigtech-us' ? 'top' : 'bottom');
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
      <p class="summary-text">${renderInlineMarkup(data.summary)}</p>
    </div>`
    : '';

  const skillsHtml = `
    <div class="section">
      ${sectionTitleHtml(mode, '专业技能', 'Skills')}
      <ul class="clean-list">
${data.skills.map(s => `        <li><strong>${escapeHtml(s.label)}：</strong>${renderInlineMarkup(s.detail)}</li>`).join('\n')}
      </ul>
    </div>`;

  const projectsHtml = `
    <div class="section">
      ${sectionTitleHtml(mode, '项目经历', 'Projects')}
${data.projects.map(p => {
  const introBlock = p.intro
    ? `\n        <div class="proj-sub"><strong>项目介绍：</strong>${renderInlineMarkup(p.intro)}</div>`
    : '';
  const bulletsBlock = (p.bullets || []).map(b => `          <li>${renderInlineMarkup(b)}</li>`).join('\n');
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
      ${sectionTitleHtml(mode, '专业实践经历', 'Experience')}
${expList.map(exp => {
  const bullets = (exp.bullets || []).map(b => `        <li>${renderInlineMarkup(b)}</li>`).join('\n');
  return `      <div class="item-header">
        <div class="item-title">${escapeHtml(exp.org)}</div>
        <div class="item-meta">${escapeHtml(exp.period || '')}</div>
      </div>
      <ul class="clean-list">
${bullets}
      </ul>`;
}).join('\n')}
    </div>`
    : '';

  const edu = data.education;
  const eduTitleLeft = [edu.school, edu.major, edu.degree].filter(Boolean).map(escapeHtml).join(' ｜ ');
  const coursesHtml = edu.courses
    ? `\n      <div class="edu-detail"><strong>主修课程：</strong>${renderInlineMarkup(edu.courses)}</div>`
    : '';
  const honorsHtml = edu.honors
    ? `\n      <div class="edu-detail"><strong>荣誉与资质：</strong>${renderInlineMarkup(edu.honors)}</div>`
    : '';

  const eduHtml = `
    <div class="section edu-block">
      ${sectionTitleHtml(mode, '教育背景与荣誉资质', 'Education & Certifications')}
      <div class="edu-line">
        <span>${eduTitleLeft}</span>
        <span>${escapeHtml(edu.period || '')}</span>
      </div>${coursesHtml}${honorsHtml}
    </div>`;

  const selfList = Array.isArray(data.selfEvaluation) ? data.selfEvaluation : [];
  const selfHtml = (includeSelf && selfList.length)
    ? `
    <div class="section exp-block">
      ${sectionTitleHtml(mode, '自我评价', 'Self-evaluation')}
      <ul class="clean-list">
${selfList.map(item => `        <li><strong>${escapeHtml(item.label)}：</strong>${renderInlineMarkup(item.detail)}</li>`).join('\n')}
      </ul>
    </div>`
    : '';

  const openDiv = interactive
    ? `<div class="cv-page" id="cvRoot" contenteditable="true" spellcheck="false">`
    : `<div class="cv-page">`;

  const bodyBlocks = eduPos === 'top'
    ? [headerBlock, summaryHtml, eduHtml, skillsHtml, projectsHtml, expHtml, selfHtml]
    : [headerBlock, summaryHtml, skillsHtml, projectsHtml, expHtml, eduHtml, selfHtml];

  return `${openDiv}
${bodyBlocks.filter(Boolean).join('\n')}
  </div>`;
}

export function buildPureHtml(data, modeOverride, baseDir = null) {
  const mode = resolveMode(data, modeOverride);
  const title = escapeHtml(data.outputFileName || `${data.name}-简历`);
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>${buildCoreCss(mode, data.theme)}</style>
</head>
<body>
  ${buildCvBodyHtml(data, mode, false, baseDir)}
</body>
</html>
`;
}

export function buildInteractiveHtml(data, modeOverride, baseDir = null) {
  const mode = resolveMode(data, modeOverride);
  const baseName = escapeHtml(data.outputFileName || `${data.name}-简历`);
  const storageKey = `cn_resume_v2_${mode}_${Buffer.from(baseName).toString('hex').slice(0, 10)}`;
  const hasPhotoControls = mode !== 'bigtech-us';
  const showPhotoInit = hasPhotoControls && data?.theme?.showPhoto !== false;
  const modeLabel = mode === 'bigtech-us' ? '模式2·硅谷大厂1页版' : '模式1·直聘高密度版';
  const defaultFontPt = Number(data?.theme?.fontSizePt) > 0
    ? Number(data.theme.fontSizePt)
    : (mode === 'bigtech-us' ? 8.7 : 9.4);
  const printableHeightMm = mode === 'bigtech-us' ? 279 : 275;
  const padVerticalMm = mode === 'bigtech-us' ? 9 : 11;
  const photoControls = hasPhotoControls
    ? `<input type="file" id="photoInput" accept="image/*" style="display: none;">
      <button type="button" class="ed-btn" id="btnPhoto">📷 替换证件照</button>
      <button type="button" class="ed-btn" id="btnTogglePhoto">${showPhotoInit ? '🖼️ 隐藏证件照位' : '🖼️ 显示证件照位'}</button>`
    : '';

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>${baseName}（浏览器直接编辑版）</title>
  <style id="cv-core-style">${buildCoreCss(mode, data.theme)}</style>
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

    .cv-photo-slot, .cv-photo {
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
      <span class="editor-hint">[${modeLabel}] 点文字即改（纯文本粘贴）；打印将自动生成<strong>多页标准 A4 PDF</strong>（非长截图）。</span>
    </div>
    <div class="editor-actions">
      ${photoControls}
      <button type="button" class="ed-btn" id="btnFontDec" title="缩小正文字号">A-</button>
      <span class="font-readout" id="fontReadout">${defaultFontPt}pt</span>
      <button type="button" class="ed-btn" id="btnFontInc" title="放大正文字号">A+</button>
      <button type="button" class="ed-btn" id="btnSave">💾 暂存</button>
      <button type="button" class="ed-btn" id="btnExportHtml">⬇️ 导出纯净ATS版HTML</button>
      <button type="button" class="ed-btn primary" id="btnPrint" title="打印弹窗请选择：另存为 PDF / A4 / 取消勾选页眉页脚 / 勾选背景图形">🖨️ 导出 A4 PDF</button>
      <button type="button" class="ed-btn" id="btnReset">↺ 恢复初稿</button>
    </div>
  </div>

  <div class="editor-stage" id="editorStage">
    <div class="page-guides" id="pageGuides" aria-hidden="true"></div>
    ${buildCvBodyHtml(data, mode, true, baseDir)}
  </div>

  <script>
    (function () {
      const MODE = '${mode}';
      const STORAGE_KEY = '${storageKey}';
      const FONT_KEY = STORAGE_KEY + '_fontPt';
      const PRINTABLE_MM = ${printableHeightMm};
      const PAD_V_MM = ${padVerticalMm};
      const DEFAULT_FONT_PT = ${defaultFontPt};

      const cvRoot = document.getElementById('cvRoot');
      const pageGuides = document.getElementById('pageGuides');
      const pageBadge = document.getElementById('pageBadge');
      const mmRuler = document.getElementById('mmRuler');
      const coreStyle = document.getElementById('cv-core-style');
      const photoInput = document.getElementById('photoInput');
      const btnPhoto = document.getElementById('btnPhoto');
      const btnTogglePhoto = document.getElementById('btnTogglePhoto');
      const btnFontDec = document.getElementById('btnFontDec');
      const btnFontInc = document.getElementById('btnFontInc');
      const fontReadout = document.getElementById('fontReadout');
      const btnSave = document.getElementById('btnSave');
      const btnExportHtml = document.getElementById('btnExportHtml');
      const btnPrint = document.getElementById('btnPrint');
      const btnReset = document.getElementById('btnReset');

      let currentFontPt = DEFAULT_FONT_PT;
      let cachedPhotoHtml = '<div class="cv-photo-slot" id="photoSlot" contenteditable="false" title="点击或用上方按钮替换证件照">一寸证件照<br>点击替换</div>';

      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        cvRoot.innerHTML = saved;
      }

      const savedFont = parseFloat(localStorage.getItem(FONT_KEY) || '');
      if (Number.isFinite(savedFont) && savedFont >= 7.6 && savedFont <= 11.2) {
        applyFontSize(savedFont, false);
      }

      function applyFontSize(pt, persist) {
        currentFontPt = Math.round(pt * 10) / 10;
        coreStyle.textContent = coreStyle.textContent.replace(
          /(html,\s*body\s*\{[\s\S]*?font-size:\s*)[\d.]+pt/i,
          '$1' + currentFontPt + 'pt'
        );
        fontReadout.textContent = currentFontPt.toFixed(1) + 'pt';
        if (persist) {
          localStorage.setItem(FONT_KEY, String(currentFontPt));
        }
        updatePaginationGuides();
      }

      function updatePaginationGuides() {
        const rulerWidth = mmRuler.getBoundingClientRect().width;
        if (!rulerWidth) return;
        const pxPerMm = rulerWidth / 100;
        const printablePx = PRINTABLE_MM * pxPerMm;
        const padTopPx = PAD_V_MM * pxPerMm;
        const padTotalPx = PAD_V_MM * 2 * pxPerMm;
        const contentHeight = Math.max(1, cvRoot.scrollHeight - padTotalPx);
        const estPages = Math.max(1, Math.ceil((contentHeight - 3) / printablePx));
        const lastFill = Math.min(100, Math.max(1, Math.round(((contentHeight - (estPages - 1) * printablePx) / printablePx) * 100)));

        pageGuides.innerHTML = '';
        for (let p = 1; p < estPages; p++) {
          const line = document.createElement('div');
          line.className = 'page-break-line';
          line.style.top = Math.round(padTopPx + p * printablePx) + 'px';
          const label = document.createElement('span');
          label.className = 'page-break-label';
          label.textContent = '第 ' + p + ' 页底 / 第 ' + (p + 1) + ' 页顶（A4 分页参考线）';
          line.appendChild(label);
          pageGuides.appendChild(line);
        }

        pageBadge.className = 'page-badge';
        if (MODE === 'bigtech-us') {
          if (estPages === 1) {
            pageBadge.textContent = '预计 1 页 A4（填充 ' + lastFill + '% · 符合大厂1页标准）';
          } else {
            pageBadge.className = 'page-badge danger';
            pageBadge.textContent = '⚠️ 预计 ' + estPages + ' 页（大厂版建议点 A- 缩至 1 页）';
          }
        } else {
          if (estPages >= 2 && estPages <= 3 && lastFill >= 35) {
            pageBadge.textContent = '预计 ' + estPages + ' 页 A4（末页填充 ' + lastFill + '%）';
          } else if (estPages > 3) {
            pageBadge.className = 'page-badge danger';
            pageBadge.textContent = '⚠️ 预计 ' + estPages + ' 页（建议点 A- 微缩至 2-3 页）';
          } else {
            pageBadge.className = 'page-badge warn';
            pageBadge.textContent = '预计 ' + estPages + ' 页 A4（末页仅 ' + lastFill + '%，可点 A-/A+ 调满）';
          }
        }
      }

      function syncPhotoToggleLabel() {
        if (!btnTogglePhoto) return;
        const present = Boolean(cvRoot.querySelector('#photoSlot, .cv-photo'));
        btnTogglePhoto.textContent = present ? '🖼️ 隐藏证件照位' : '🖼️ 显示证件照位';
      }

      function bindPhotoClick() {
        if (!photoInput) return;
        const target = cvRoot.querySelector('#photoSlot, .cv-photo');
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
            let oldEl = cvRoot.querySelector('#photoSlot, .cv-photo');
            if (!oldEl) {
              const contactSec = cvRoot.querySelector('.contact-section');
              if (!contactSec) return;
              const slot = document.createElement('div');
              contactSec.appendChild(slot);
              oldEl = slot;
            }
            const img = document.createElement('img');
            img.className = 'cv-photo';
            img.id = 'photoSlot';
            img.setAttribute('contenteditable', 'false');
            img.alt = '一寸证件照';
            img.src = ev.target.result;
            oldEl.replaceWith(img);
            bindPhotoClick();
            localStorage.setItem(STORAGE_KEY, cvRoot.innerHTML);
            updatePaginationGuides();
          };
          reader.readAsDataURL(file);
        });
      }

      if (btnTogglePhoto) {
        btnTogglePhoto.addEventListener('click', function () {
          const existing = cvRoot.querySelector('#photoSlot, .cv-photo');
          if (existing) {
            cachedPhotoHtml = existing.outerHTML;
            existing.remove();
          } else {
            const contactSec = cvRoot.querySelector('.contact-section');
            if (contactSec) {
              contactSec.insertAdjacentHTML('beforeend', cachedPhotoHtml);
              bindPhotoClick();
            }
          }
          syncPhotoToggleLabel();
          localStorage.setItem(STORAGE_KEY, cvRoot.innerHTML);
          updatePaginationGuides();
        });
      }

      btnFontDec.addEventListener('click', function () {
        if (currentFontPt > 7.6) applyFontSize(currentFontPt - 0.2, true);
      });

      btnFontInc.addEventListener('click', function () {
        if (currentFontPt < 11.2) applyFontSize(currentFontPt + 0.2, true);
      });

      cvRoot.addEventListener('input', function () {
        localStorage.setItem(STORAGE_KEY, cvRoot.innerHTML);
        updatePaginationGuides();
      });

      btnSave.addEventListener('click', function () {
        localStorage.setItem(STORAGE_KEY, cvRoot.innerHTML);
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
        const coreCss = coreStyle.textContent;
        const cleanHtml = '<!DOCTYPE html>\\n<html lang="zh-CN">\\n<head>\\n  <meta charset="UTF-8">\\n  <title>${baseName}</title>\\n  <style>' +
          coreCss +
          '</' + 'style>\\n</' + 'head>\\n<body>\\n' +
          clone.outerHTML +
          '\\n</' + 'body>\\n</html>\\n';
        const blob = new Blob([cleanHtml], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = '${baseName}.html';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });

      btnReset.addEventListener('click', function () {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(FONT_KEY);
        location.reload();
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

export function buildPlainText(data, modeOverride) {
  const mode = resolveMode(data, modeOverride);
  const c = data.contact;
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
  for (const s of data.skills) {
    lines.push(`• ${s.label}：${stripInlineMarkup(s.detail)}`);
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
    lines.push('【专业实践经历 Experience】');
    lines.push('====================================================================');
    for (const exp of data.experience) {
      lines.push(`${exp.org}${exp.period ? ` ｜ ${exp.period}` : ''}`);
      for (const b of exp.bullets || []) {
        lines.push(`• ${stripInlineMarkup(b)}`);
      }
    }
  }

  const edu = data.education;
  lines.push('');
  lines.push('====================================================================');
  lines.push('【教育背景与荣誉资质 Education & Certifications】');
  lines.push('====================================================================');
  lines.push([edu.school, edu.major, edu.degree, edu.period].filter(Boolean).join(' ｜ '));
  if (edu.courses) lines.push(`主修课程：${stripInlineMarkup(edu.courses)}`);
  if (edu.honors) lines.push(`荣誉与资质：${stripInlineMarkup(edu.honors)}`);

  if (includeSelf && Array.isArray(data.selfEvaluation) && data.selfEvaluation.length) {
    lines.push('');
    lines.push('====================================================================');
    lines.push('【自我评价 Self-evaluation】');
    lines.push('====================================================================');
    for (const item of data.selfEvaluation) {
      lines.push(`• ${item.label}：${stripInlineMarkup(item.detail)}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

export function buildAllFromFile(inputPath, outDir, modeOverride = null) {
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

  writeFileSync(purePath, buildPureHtml(data, mode, baseDir), 'utf8');
  writeFileSync(editorPath, buildInteractiveHtml(data, mode, baseDir), 'utf8');
  writeFileSync(textPath, buildPlainText(data, mode), 'utf8');

  return { purePath, editorPath, textPath, baseName, mode };
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    showHelp();
    process.exit(0);
  }
  let inputFile = null;
  let outDir = null;
  let mode = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out-dir' && args[i + 1]) {
      outDir = args[++i];
    } else if (args[i] === '--mode' && args[i + 1]) {
      mode = args[++i];
    } else if (!args[i].startsWith('-')) {
      inputFile = args[i];
    }
  }
  if (!inputFile) {
    console.error('Error: missing <resume-data.json> argument.');
    process.exit(1);
  }
  const res = buildAllFromFile(inputFile, outDir, mode);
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
