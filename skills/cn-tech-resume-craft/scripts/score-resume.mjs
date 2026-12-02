#!/usr/bin/env node

/**
 * score-resume.mjs — Offline Dual-Gate Resume Scorer (ATS Parseability + Mode-Aware HR Audit).
 *
 * Modes:
 *   boss-cn (default) — Boss Zhipin / domestic industrial engineering audit rules
 *   bigtech-us        — Silicon Valley / big-tech 1-page strict minimalist audit rules
 *
 * Usage:
 *   node score-resume.mjs <cv.html> [--mode boss-cn|bigtech-us] [--keywords "C#,WinForm,Halcon"] [--min-score 85] [--json]
 *   node score-resume.mjs --help
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditResumeContent } from './audit-content.mjs';

const VALID_MODES = new Set(['boss-cn', 'bigtech-us']);

const WEIGHTS = {
  text: 15,
  sections: 20,
  contact: 15,
  layout: 20,
  images: 10,
  fonts: 10,
  charset: 5,
  hidden: 5,
};

const ATS_SAFE_FONTS = new Set([
  'arial', 'helvetica', 'helvetica neue', 'liberation sans', 'dejavu sans',
  'calibri', 'candara', 'corbel', 'segoe ui', 'tahoma', 'verdana', 'trebuchet ms',
  'times new roman', 'times', 'georgia', 'cambria', 'garamond', 'book antiqua',
  'palatino', 'palatino linotype', 'lato', 'roboto', 'open sans', 'noto sans',
  'source sans pro', 'pt sans',
  'pingfang sc', 'hiragino sans gb', 'microsoft yahei', 'noto sans cjk sc',
  'noto sans sc', 'source han sans sc', 'pingfang tc', 'microsoft jhenghei',
  'noto sans cjk tc', 'noto sans tc', 'source han sans tc',
]);

const GENERIC_FAMILIES = new Set([
  'sans-serif', 'serif', 'monospace', 'cursive', 'fantasy', 'system-ui',
  'ui-sans-serif', 'ui-serif', 'ui-monospace', 'ui-rounded', 'inherit', 'initial', 'unset',
]);

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_CANDIDATE_RE = /\+?\(?\d[\d\s().-]{6,23}\d/g;

function collapse(text) {
  return text.replace(/\s+/g, ' ').trim();
}

function stripNonContentRegions(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\b[^>]*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
}

function decodeBasicEntities(text) {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ');
}

function extractVisibleText(html) {
  return collapse(decodeBasicEntities(stripNonContentRegions(html).replace(/<\/?[a-zA-Z][^>]*>/g, ' ')));
}

function extractHeadings(html) {
  const out = [];
  for (const m of html.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi)) {
    out.push(collapse(decodeBasicEntities(m[1].replace(/<[^>]+>/g, ' '))).toLowerCase());
  }
  for (const m of html.matchAll(/<[^>]*class\s*=\s*"[^"]*\bsection-title\b[^"]*"[^>]*>([\s\S]*?)<\/(?:div|h[1-6]|p|section)>/gi)) {
    out.push(collapse(decodeBasicEntities(m[1].replace(/<[^>]+>/g, ' '))).toLowerCase());
  }
  return [...new Set(out.filter(Boolean))];
}

function hasPhoneNumber(text) {
  const candidates = text.match(PHONE_CANDIDATE_RE);
  if (!candidates) return false;
  return candidates.slice(0, 50).some(c => (c.match(/\d/g) || []).length >= 9);
}

function linkContacts(html) {
  let email = false;
  let phone = false;
  for (const m of stripNonContentRegions(html).matchAll(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const href = (m[1] ?? m[2]).trim();
    if (/^mailto:.+@.+/i.test(href)) email = true;
    else if (/^tel:.*\d/i.test(href)) phone = true;
  }
  return { email, phone };
}

function hasMultiColumn(blob) {
  const count = blob.match(/column-count\s*:\s*(\d+)/i);
  if (count && Number(count[1]) >= 2) return true;
  for (const m of blob.matchAll(/\bcolumns\s*:\s*([^;{}]+)/gi)) {
    for (const token of m[1].trim().split(/\s+/)) {
      if (/^\d+$/.test(token) && Number(token) >= 2) return true;
    }
  }
  return false;
}

function parseFontFamilies(decl) {
  return decl
    .replace(/var\([^)]*\)/gi, ' ')
    .split(',')
    .map(raw => raw.replace(/['"()]/g, '').trim().toLowerCase())
    .filter(Boolean);
}

function gradeFor(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

export function auditResumeHtml(html, opts = {}) {
  const mode = opts.mode || 'boss-cn';
  if (!VALID_MODES.has(mode)) {
    throw new Error(`Invalid mode "${mode}". Expected "boss-cn" or "bigtech-us".`);
  }

  const text = extractVisibleText(html);
  const css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join('\n');
  const inlineStyles = [...html.matchAll(/style\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map(m => m[1] ?? m[2]);
  const styleBlobs = [css, ...inlineStyles];
  const atsIssues = [];
  let score = 0;

  // 1. Selectable text
  if (text.length >= 300) score += WEIGHTS.text;
  else atsIssues.push({ id: 'text-layer', severity: 'critical', message: `Visible text too short (${text.length} chars < 300).` });

  // 2. Section headings
  const headingBlob = extractHeadings(html).join(' | ');
  const startsWord = terms => new RegExp(`(?<![\\p{L}\\p{N}])(?:${terms.join('|')})`, 'u');
  const required = [
    { name: 'Experience', re: startsWord(['experience', 'work history', '工作经历', '专业实践经历', '实践经历']) },
    { name: 'Education', re: startsWord(['education', '教育背景', '教育经历']) },
    { name: 'Skills', re: startsWord(['skills', '技能', '专业技能']) },
  ];
  const missingHeadings = [];
  for (const s of required) {
    if (s.re.test(headingBlob)) score += 5;
    else missingHeadings.push(s.name);
  }
  const bonus = [/summary|profile|objective/, /projects/, /certificat|licenses/]
    .filter(re => re.test(headingBlob)).length;
  score += Math.min(5, bonus * 2);
  if (missingHeadings.length) {
    atsIssues.push({
      id: 'section-headings',
      severity: missingHeadings.length >= 2 ? 'critical' : 'warning',
      message: `Missing standard section heading(s): ${missingHeadings.join(', ')}`,
    });
  }

  // 3. Contact info outside semantic <header>/<footer>
  const bodyOnlyHtml = html
    .replace(/<header\b[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer\b[\s\S]*?<\/footer>/gi, ' ');
  const bodyText = extractVisibleText(bodyOnlyHtml);
  const links = linkContacts(html);
  const bodyLinks = linkContacts(bodyOnlyHtml);
  const hasEmail = EMAIL_RE.test(text) || links.email;
  const emailInBody = EMAIL_RE.test(bodyText) || bodyLinks.email;
  const hasPhone = hasPhoneNumber(text) || links.phone;

  if (emailInBody) score += 10;
  else if (hasEmail) atsIssues.push({ id: 'email-in-header-footer', severity: 'critical', message: 'Email found only inside <header>/<footer>.' });
  else atsIssues.push({ id: 'email-missing', severity: 'critical', message: 'No email address found.' });

  if (hasPhone) score += 5;
  else atsIssues.push({ id: 'phone-missing', severity: 'info', message: 'No phone number >= 9 digits detected.' });

  // 4. Single-column layout
  let layout = WEIGHTS.layout;
  const tableTags = (html.match(/<table\b/gi) || []).length;
  const multiColumn = styleBlobs.some(hasMultiColumn);
  const absPos = (css.match(/position\s*:\s*absolute/gi) || []).length
    + inlineStyles.filter(s => /position\s*:\s*absolute/i.test(s)).length;

  if (tableTags > 0) {
    layout -= 12;
    atsIssues.push({ id: 'layout-tables', severity: 'critical', message: `Found ${tableTags} <table> layout tag(s).` });
  }
  if (multiColumn) {
    layout -= 8;
    atsIssues.push({ id: 'multi-column', severity: 'warning', message: 'CSS multi-column layout detected.' });
  }
  if (absPos > 0) {
    layout -= 4;
    atsIssues.push({ id: 'absolute-positioning', severity: 'warning', message: `Found ${absPos} position:absolute declaration(s).` });
  }
  score += Math.max(0, layout);

  // 5. Images
  let imageScore = WEIGHTS.images;
  const imgs = [...stripNonContentRegions(html).matchAll(/<img\b[^>]*>/gi)].map(m => m[0]);
  const nonPhotoImgs = imgs.filter(tag => !/class\s*=\s*(?:"[^"]*\bcv-photo\b[^"]*"|'[^']*\bcv-photo\b[^']*')/i.test(tag));
  if (nonPhotoImgs.length > 0 && text.length < 800) {
    imageScore = 0;
    atsIssues.push({ id: 'images-text-baked', severity: 'critical', message: 'Non-photo images detected with low text length.' });
  } else if (nonPhotoImgs.length > 0) {
    imageScore -= 5;
    atsIssues.push({ id: 'images-non-photo', severity: 'warning', message: `Found ${nonPhotoImgs.length} non-photo image(s).` });
  }
  score += Math.max(0, imageScore);

  // 6. Fonts
  const families = new Set();
  for (const blob of styleBlobs) {
    for (const m of blob.matchAll(/font-family\s*:\s*([^;{}]+)/gi)) {
      for (const fam of parseFontFamilies(m[1])) {
        if (!GENERIC_FAMILIES.has(fam)) families.add(fam);
      }
    }
  }
  const unsafeFonts = [...families].filter(f => !ATS_SAFE_FONTS.has(f));
  if (unsafeFonts.length === 0) score += WEIGHTS.fonts;
  else {
    score += Math.max(0, WEIGHTS.fonts - unsafeFonts.length * 3);
    atsIssues.push({ id: 'fonts', severity: 'warning', message: `Non-standard font(s): ${unsafeFonts.join(', ')}` });
  }

  // 7. Charset
  if (/<meta[^>]*charset\s*=\s*["']?\s*utf-8/i.test(html)) score += WEIGHTS.charset;
  else atsIssues.push({ id: 'charset', severity: 'warning', message: 'Missing <meta charset="utf-8">.' });

  // 8. Hidden text / stuffing
  const hiddenSignals = [];
  if (styleBlobs.some(s => /display\s*:\s*none/i.test(s))) hiddenSignals.push('display:none');
  if (styleBlobs.some(s => /visibility\s*:\s*hidden/i.test(s))) hiddenSignals.push('visibility:hidden');
  if (styleBlobs.some(s => /font-size\s*:\s*0(?:px|pt|em|rem|%)?\b/i.test(s))) hiddenSignals.push('font-size:0');
  if (inlineStyles.some(s => /(?:^|;)\s*(?:-webkit-text-fill-)?color\s*:\s*(?:#fff(?:fff)?\b|white\b|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))/i.test(s))) {
    hiddenSignals.push('inline white text');
  }
  if (hiddenSignals.length === 0) score += WEIGHTS.hidden;
  else atsIssues.push({ id: 'hidden-text', severity: 'warning', message: `Hidden text signal(s): ${hiddenSignals.join(', ')}` });

  score = Math.max(0, Math.min(100, Math.round(score)));

  // Part B: Mode-Aware HR / Quality Audit
  const hrIssues = [];
  const addHr = (id, severity, message) => hrIssues.push({ id, severity, message });

  if (/期望薪资|工作年限\s*[：:]/.test(text)) {
    addHr('forbidden-header-fields', 'critical', 'Found 期望薪资 or 工作年限 label.');
  }

  const sensitiveMatches = text.match(/OpenClash|Clash\s*Verge|Hysteria\s*2|Shadowrocket|科学上网|翻墙|淘宝代开|Upwork接单/gi);
  if (sensitiveMatches) {
    addHr('sensitive-terms', 'critical', `Found sensitive/unsuitable term(s): ${[...new Set(sensitiveMatches)].join(', ')}`);
  }

  if (/出生年月\s*[：:]|年龄\s*[：:]\s*\d{2}/.test(text)) {
    addHr('age-exposed', 'warning', 'Found 出生年月 or 年龄 label; omit age to avoid bias.');
  }

  const bareMobile = text.match(/(?<!\d)1[3-9]\d{9}(?!\d)/g);
  if (bareMobile) {
    addHr('phone-unformatted', 'warning', `Mobile phone not formatted as 3-4-4: ${bareMobile.join(', ')}`);
  }

  if (mode === 'boss-cn' && /@gmail\.com\b/i.test(text)) {
    addHr('gmail-domestic-risk', 'warning', 'Using @gmail.com in boss-cn mode; consider QQ/163/126 for domestic delivery.');
  }

  if (mode === 'bigtech-us') {
    if (/一寸证件照|<img[^>]*class\s*=\s*["'][^"']*cv-photo/i.test(html)) {
      addHr('bigtech-photo-warning', 'warning', 'bigtech-us mode discourages ID photos on tech resumes.');
    }
    if (/自我评价|Self-evaluation/i.test(headingBlob)) {
      addHr('bigtech-self-eval-warning', 'warning', 'bigtech-us mode recommends omitting Self-evaluation to keep resume strictly 1 page.');
    }
  }

  const lowBallOrCliche = text.match(/现场调试|驻厂调机|精通一切|效果显著|团队荣誉感强|全面赋能|深度赋能|打造闭环|高可用闭环|颠覆性|善用\s*AI\s*工具|卓越的跨团队/g);
  if (lowBallOrCliche) {
    addHr('cliche-or-lowball', 'warning', `Avoid cliché, AI buzzwords, or role-devaluing term(s): ${[...new Set(lowBallOrCliche)].join(', ')}`);
  }

  // Anti-AI-smell checks: inline bold spam in body text, robotic colon subheadings, repeated credentials
  const strippedHtml = stripNonContentRegions(html);
  const bodyBlocks = [
    ...strippedHtml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi),
    ...strippedHtml.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi),
  ];
  let inlineBoldCount = 0;
  let colonSubheadingCount = 0;
  for (const m of bodyBlocks) {
    const inner = m[1];
    const boldHits = inner.match(/<(?:strong|b)\b/gi);
    if (boldHits) inlineBoldCount += boldHits.length;
    const itemText = collapse(decodeBasicEntities(inner.replace(/<[^>]+>/g, ' ')));
    if (/^[\u4e00-\u9fa5A-Za-z0-9/+#、与及和（）()\s-]{2,14}[：:]/.test(itemText)) {
      colonSubheadingCount += 1;
    }
  }
  if (inlineBoldCount >= 4) {
    addHr('ai-bold-spam', 'warning', `Detected ${inlineBoldCount} inline bold tags inside body text; real engineering resumes keep body copy regular weight (strong AI-generated smell).`);
  }
  if (colonSubheadingCount >= 6) {
    addHr('ai-colon-subheading-spam', 'warning', `Detected ${colonSubheadingCount} bullets starting with robotic 'Label：' colon subheadings; rewrite into natural direct engineering sentences.`);
  }

  const repeatedTokens = [];
  for (const tok of ['CET-6', 'C1', '蓝桥杯']) {
    const escapedTok = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const hits = (text.match(new RegExp(escapedTok, 'gi')) || []).length;
    if (hits >= 3) repeatedTokens.push(`${tok}(x${hits})`);
  }
  if (repeatedTokens.length) {
    addHr('repeated-credential-spam', 'warning', `Credential token(s) repeated >= 3 times (${repeatedTokens.join(', ')}); state each certificate once to avoid padding.`);
  }

  if (/普通话二[甲乙]/.test(text)) {
    addHr('low-value-cert', 'warning', 'Putonghua certificate usually adds no value to engineering roles; omit.');
  }

  const bootcampMatch = text.match(/全脱产|脱产集训|培训班|早九晚九/g);
  if (bootcampMatch) {
    addHr('bootcamp-phrasing', 'warning', `Avoid training-camp phrasing (${[...new Set(bootcampMatch)].join(', ')}); reframe as 项目研发实践 or 专项工程实践.`);
  }

  if (/一寸证件照\s*(?:替换区|点击替换)/.test(text)) {
    addHr('placeholder-photo-slot', 'info', 'Unreplaced ID photo placeholder detected; upload an ID photo or toggle photo off before final delivery.');
  }

  if (mode === 'boss-cn' && /意向城市\s*[：:]/.test(text)) {
    addHr('hardcoded-target-city', 'info', 'Found hardcoded 意向城市; omit if applying across multiple cities so HR does not question relocation stability.');
  }

  const metricThreshold = mode === 'bigtech-us' ? 5 : 3;
  const metricHits = text.match(/\d+(?:\.\d+)?\s*(?:mm|μm|um|px|%|s|ms|fps|pcs\/min|万|次|件)/gi) || [];
  if (metricHits.length < metricThreshold) {
    addHr('low-quantification', 'warning', `Low quantified metric density (${metricHits.length} hits < ${metricThreshold}); add measurable impact numbers.`);
  }

  const projTitles = [...html.matchAll(/<div class="item-title">([\s\S]*?)<\/div>/gi)]
    .map(m => collapse(decodeBasicEntities(m[1].replace(/<[^>]+>/g, ' '))));
  const seenTitles = new Set();
  for (const t of projTitles) {
    if (seenTitles.has(t)) {
      addHr('duplicate-project', 'critical', `Duplicate project/experience title found: ${t}`);
    }
    seenTitles.add(t);
  }

  // Part C: Optional Keyword Coverage
  let keywordCoverage = null;
  if (opts.keywords) {
    const list = (Array.isArray(opts.keywords) ? opts.keywords : String(opts.keywords).split(','))
      .map(k => k.trim())
      .filter(k => k.length >= 2);
    const uniqueKeywords = [...new Set(list)];
    if (uniqueKeywords.length) {
      const hay = text.toLowerCase();
      const found = uniqueKeywords.filter(k => hay.includes(k.toLowerCase()));
      const missing = uniqueKeywords.filter(k => !hay.includes(k.toLowerCase()));
      keywordCoverage = {
        total: uniqueKeywords.length,
        found: found.length,
        percent: Math.round((found.length / uniqueKeywords.length) * 100),
        missing,
      };
    }
  }

  const minScore = Number(opts.minScore ?? 85);
  const contentAudit = auditResumeContent(html, { minScore: Number(opts.minContentScore ?? 85) });
  const mappedToHr = new Set(['humanizer-inline-bold', 'humanizer-colon-subheading', 'repeated-credential-spam']);
  for (const cIss of contentAudit.issues) {
    if (!mappedToHr.has(cIss.id)) {
      addHr(cIss.id, cIss.severity, `[${cIss.source}] ${cIss.message}`);
    }
  }

  const atsCriticalCount = atsIssues.filter(i => i.severity === 'critical').length;
  const hrCriticalCount = hrIssues.filter(i => i.severity === 'critical').length;
  const pass = score >= minScore && contentAudit.pass && atsCriticalCount === 0 && hrCriticalCount === 0;

  return {
    pass,
    mode,
    minScore,
    ats: {
      score,
      grade: gradeFor(score),
      criticalCount: atsCriticalCount,
      issues: atsIssues,
    },
    contentAudit: {
      score: contentAudit.score,
      grade: contentAudit.grade,
      aiRiskLevel: contentAudit.aiRiskLevel,
      pass: contentAudit.pass,
      issueCount: contentAudit.issues.length,
    },
    hrAudit: {
      criticalCount: hrCriticalCount,
      warningCount: hrIssues.filter(i => i.severity === 'warning').length,
      infoCount: hrIssues.filter(i => i.severity === 'info').length,
      metricHitsCount: metricHits.length,
      issues: hrIssues,
    },
    keywordCoverage,
  };
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    console.log('Usage: node score-resume.mjs <cv.html> [--mode boss-cn|bigtech-us] [--keywords "a,b,c"] [--min-score 85] [--json]');
    process.exit(0);
  }

  let file = null;
  let mode = 'boss-cn';
  let keywords = null;
  let minScore = 85;
  let asJson = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--mode' && args[i + 1]) mode = args[++i];
    else if (args[i] === '--keywords' && args[i + 1]) keywords = args[++i];
    else if (args[i] === '--min-score' && args[i + 1]) minScore = Number(args[++i]);
    else if (args[i] === '--json') asJson = true;
    else if (!args[i].startsWith('-')) file = args[i];
  }

  if (!file || !existsSync(resolve(file))) {
    console.error(`Error: HTML file not found: ${file}`);
    process.exit(1);
  }

  const html = readFileSync(resolve(file), 'utf8');
  const result = auditResumeHtml(html, { mode, keywords, minScore });

  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`[${result.mode}] ATS Score: ${result.ats.score}/100 (Grade ${result.ats.grade}) | Content/Anti-AI: ${result.contentAudit.score}/100 (${result.contentAudit.aiRiskLevel}) | Pass: ${result.pass}`);
    console.log(`ATS Issues: ${result.ats.issues.length} | HR Issues: ${result.hrAudit.issues.length}`);
    for (const iss of [...result.ats.issues, ...result.hrAudit.issues]) {
      console.log(`  [${iss.severity}] (${iss.id}) ${iss.message}`);
    }
    if (result.keywordCoverage) {
      console.log(`Keywords: ${result.keywordCoverage.found}/${result.keywordCoverage.total} (${result.keywordCoverage.percent}%)`);
      if (result.keywordCoverage.missing.length) {
        console.log(`Missing keywords: ${result.keywordCoverage.missing.join(', ')}`);
      }
    }
  }

  process.exit(result.pass ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
