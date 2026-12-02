#!/usr/bin/env node

/**
 * audit-content.mjs — Deterministic Chinese Engineering Resume Content Humanizer & Recruiter Auditor.
 *
 * Grounded in open-source writing & recruiting benchmarks:
 *   - op7418/Humanizer-zh (MIT) — 31 Chinese AI-writing detection checkpoints
 *   - blader/humanizer (MIT) — Wikipedia "Signs of AI writing" structural & vocabulary tells
 *   - santifer/career-ops — modes/heuristics/recruiter-side.md, hm-audit.md & modes/zh/_shared.md
 *   - geekcompany/ResumeSample — Practical Chinese engineering resume phrasing & conciseness
 *
 * Accepts either a pure static HTML file (.html) OR a resume-data.json file (.json).
 * Zero external dependencies.
 *
 * Usage:
 *   node audit-content.mjs <cv.html|resume-data.json> [--min-score 90] [--json]
 *   node audit-content.mjs --help
 */

import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const SOURCES = [
  'op7418/Humanizer-zh (MIT)',
  'blader/humanizer (MIT)',
  'santifer/career-ops (recruiter-side.md & hm-audit.md)',
  'geekcompany/ResumeSample',
];

const METRIC_RE = /\d+(?:\.\d+)?\s*(?:mm|μm|um|px|%|s|ms|fps|pcs\/min|万|次|件|MP|PPR)/i;

function collapse(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function stripNonContentRegions(html) {
  return String(html || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\b[^>]*>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg\b[^>]*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
}

function decodeBasicEntities(text) {
  return String(text || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripHtmlTags(fragment) {
  return collapse(decodeBasicEntities(String(fragment || '').replace(/<\/?[a-zA-Z][^>]*>/g, ' ')));
}

function stripMarkdownMarkup(raw) {
  return collapse(
    String(raw || '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
  );
}

function extractFromJson(data) {
  const rawBodyStrings = [];
  if (data.summary) rawBodyStrings.push(String(data.summary));
  for (const s of data.skills || []) {
    if (s.label) rawBodyStrings.push(String(s.label));
    if (s.detail) rawBodyStrings.push(String(s.detail));
  }
  for (const p of data.projects || []) {
    if (p.intro) rawBodyStrings.push(String(p.intro));
    for (const b of p.bullets || []) rawBodyStrings.push(String(b));
  }
  for (const exp of data.experience || []) {
    for (const b of exp.bullets || []) rawBodyStrings.push(String(b));
  }
  if (data.education?.courses) rawBodyStrings.push(String(data.education.courses));
  if (data.education?.honors) rawBodyStrings.push(String(data.education.honors));
  for (const item of data.selfEvaluation || []) {
    if (item.label) rawBodyStrings.push(String(item.label));
    if (item.detail) rawBodyStrings.push(String(item.detail));
  }

  let inlineBoldCount = 0;
  for (const raw of rawBodyStrings) {
    const m = raw.match(/\*\*[^*]+\*\*/g);
    if (m) inlineBoldCount += m.length;
  }

  const listGroups = [];
  if (Array.isArray(data.skills) && data.skills.length) {
    listGroups.push({
      name: 'skills',
      items: data.skills.map(s => stripMarkdownMarkup(`${s.label ? `${s.label}：` : ''}${s.detail || ''}`)),
    });
  }
  if (Array.isArray(data.experience) && data.experience.length) {
    for (const exp of data.experience) {
      if (Array.isArray(exp.bullets) && exp.bullets.length) {
        listGroups.push({
          name: `experience:${exp.org || 'org'}`,
          items: exp.bullets.map(stripMarkdownMarkup),
        });
      }
    }
  }
  if (Array.isArray(data.selfEvaluation) && data.selfEvaluation.length) {
    listGroups.push({
      name: 'selfEvaluation',
      items: data.selfEvaluation.map(item => stripMarkdownMarkup(`${item.label ? `${item.label}：` : ''}${item.detail || ''}`)),
    });
  }

  const projectCards = (data.projects || []).map(p => ({
    title: stripMarkdownMarkup(p.title || ''),
    text: stripMarkdownMarkup([p.title, p.intro, ...(p.bullets || [])].filter(Boolean).join(' ')),
    bullets: (p.bullets || []).map(stripMarkdownMarkup),
  }));
  for (const p of projectCards) {
    if (p.bullets.length) {
      listGroups.push({ name: `project:${p.title.slice(0, 12)}`, items: p.bullets });
    }
  }

  const allBullets = listGroups.flatMap(g => g.items);
  const fullChunks = [
    data.name,
    data.targetRole,
    data.contact?.english,
    data.contact?.honors,
    ...rawBodyStrings.map(stripMarkdownMarkup),
  ].filter(Boolean);

  return {
    fullText: collapse(fullChunks.join('\n')),
    proseText: collapse(rawBodyStrings.map(stripMarkdownMarkup).join('\n')),
    listGroups,
    allBullets,
    projectCards,
    inlineBoldCount,
  };
}

function extractFromHtml(html) {
  const clean = stripNonContentRegions(html);
  const fullText = stripHtmlTags(clean);

  const bodyBlocks = [
    ...clean.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi),
    ...clean.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi),
    ...clean.matchAll(/<div\b[^>]*class\s*=\s*"[^"]*(?:proj-sub|edu-detail)[^"]*"[^>]*>([\s\S]*?)<\/div>/gi),
  ];

  let inlineBoldCount = 0;
  const proseChunks = [];
  for (const m of bodyBlocks) {
    const inner = m[1];
    const boldHits = inner.match(/<(?:strong|b)\b/gi);
    if (boldHits) inlineBoldCount += boldHits.length;
    proseChunks.push(stripHtmlTags(inner));
  }

  const listGroups = [];
  let listIdx = 0;
  for (const m of clean.matchAll(/<(ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    listIdx += 1;
    const items = [...m[2].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(li => stripHtmlTags(li[1])).filter(Boolean);
    if (items.length) {
      listGroups.push({ name: `${m[1].toLowerCase()}#${listIdx}`, items });
    }
  }

  const allBullets = [...clean.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(li => stripHtmlTags(li[1])).filter(Boolean);
  const projectCards = [];
  const cardStarts = [...clean.matchAll(/<div\b[^>]*class\s*=\s*"[^"]*\bproject-card\b[^"]*"[^>]*>/gi)];
  for (let i = 0; i < cardStarts.length; i++) {
    const start = cardStarts[i].index;
    let end = i + 1 < cardStarts.length ? cardStarts[i + 1].index : clean.length;
    if (i + 1 === cardStarts.length) {
      const nextSection = clean.slice(start).search(/<div\b[^>]*class\s*=\s*"[^"]*\bsection\b/i);
      if (nextSection > 0) end = start + nextSection;
    }
    projectCards.push({ text: stripHtmlTags(clean.slice(start, end)) });
  }

  return {
    fullText,
    proseText: collapse(proseChunks.join('\n')),
    listGroups,
    allBullets,
    projectCards,
    inlineBoldCount,
  };
}

function gradeFor(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

export function auditResumeContent(input, opts = {}) {
  const extracted = typeof input === 'string'
    ? (/^\s*</.test(input) || /<\/(?:html|body|div|li|p)>/i.test(input)
      ? extractFromHtml(input)
      : extractFromJson(JSON.parse(input)))
    : extractFromJson(input);

  const { fullText, proseText, listGroups, allBullets, projectCards, inlineBoldCount } = extracted;
  const issues = [];
  let deduction = 0;
  const addIssue = (id, source, severity, penalty, message, evidence = []) => {
    deduction += penalty;
    issues.push({ id, source, severity, message, evidence });
  };

  // 1. Humanizer-zh #12 — AI buzzwords & inflated vocabulary
  const buzzwordHits = [];
  const plainBuzzwords = [
    '赋能', '痛点', '兜底', '沉淀', '抓手', '矩阵', '全链路', '无缝',
    '至关重要', '深入探讨', '全面提升', '深耕', '卓越', '颠覆性',
    '显著提升', '大幅提升', '效果显著', '未来可期', '总而言之', '标志着', '彰显',
  ];
  for (const w of plainBuzzwords) {
    if (proseText.includes(w)) buzzwordHits.push(w);
  }
  const sprintHits = proseText.match(/优化冲刺|项目冲刺/g);
  if (sprintHits) buzzwordHits.push(...new Set(sprintHits));
  const metaphoricalClosedLoop = proseText.match(/(?:推进|实现|完成|工程|问题|业务|打造|高可用)[\u4e00-\u9fa5]{0,4}闭环/g);
  if (metaphoricalClosedLoop) buzzwordHits.push(...new Set(metaphoricalClosedLoop));

  if (buzzwordHits.length) {
    const uniqueHits = [...new Set(buzzwordHits)];
    const penalty = Math.min(24, uniqueHits.length * 6);
    addIssue(
      'humanizer-ai-vocab',
      'Humanizer-zh #12',
      'warning',
      penalty,
      `Found ${uniqueHits.length} AI/internet buzzword(s): ${uniqueHits.join(', ')}. Replace with plain factual engineering phrasing.`,
      uniqueHits
    );
  }

  // 2. Humanizer-zh #1 — False contrast & rhetorical pairs
  const contrastPatterns = [
    /不仅[^，。；\n]{1,20}更/g,
    /不是[^，。；\n]{1,18}而是/g,
    /与其说[^，。；\n]{1,18}不如说/g,
    /而非/g,
  ];
  const contrastHits = [];
  for (const re of contrastPatterns) {
    const m = proseText.match(re);
    if (m) contrastHits.push(...m);
  }
  if (contrastHits.length) {
    const penalty = Math.min(15, contrastHits.length * 5);
    addIssue(
      'humanizer-false-contrast',
      'Humanizer-zh #1',
      'warning',
      penalty,
      `Found ${contrastHits.length} rhetorical contrast phrase(s) (${contrastHits.slice(0, 4).join(' / ')}); state technical actions directly.`,
      contrastHits.slice(0, 6)
    );
  }

  // 3. Humanizer-zh #27 — Wordy "进行 + action" phrasing
  const jinxingHits = proseText.match(/进行[\u4e00-\u9fa5A-Za-z0-9]{2,8}(?:搭建|开发|测试|优化|管理|排查|校验|检测|分析|设计|处理|控制|验证|评估)/g) || [];
  if (jinxingHits.length) {
    const uniqueJinxing = [...new Set(jinxingHits)];
    const penalty = Math.min(12, uniqueJinxing.length * 4);
    addIssue(
      'humanizer-jinxing-verb',
      'Humanizer-zh #27',
      'warning',
      penalty,
      `Found ${uniqueJinxing.length} verbose "进行+动词" construction(s) (${uniqueJinxing.join(', ')}); use direct active verbs.`,
      uniqueJinxing
    );
  }

  // 4. Humanizer-zh #7 & career-ops — Formulaic repetitive openings inside lists
  const repetitiveLists = [];
  for (const grp of listGroups) {
    if (grp.items.length < 4) continue;
    const starterCounts = new Map();
    for (const item of grp.items) {
      const cleanStart = item.replace(/^[\d.\s•·\-]+/, '').trim();
      const head = cleanStart.slice(0, 2);
      if (head.length < 2) continue;
      starterCounts.set(head, (starterCounts.get(head) || 0) + 1);
    }
    for (const [head, count] of starterCounts.entries()) {
      const halfThreshold = grp.items.length >= 6 ? Math.ceil(grp.items.length * 0.5) : 4;
      if (count >= 4 || count >= halfThreshold) {
        repetitiveLists.push(`${grp.name}:"${head}"x${count}/${grp.items.length}`);
      }
    }
  }
  if (repetitiveLists.length) {
    const penalty = Math.min(24, repetitiveLists.length * 8);
    addIssue(
      'humanizer-opening-repetition',
      'Humanizer-zh #7 / career-ops',
      'warning',
      penalty,
      `Formulaic identical bullet openings detected (${repetitiveLists.join('; ')}); vary active verbs naturally.`,
      repetitiveLists
    );
  }

  // 5. Humanizer-zh #26 — Stacked "的" modifiers in a single sentence
  const sentences = proseText.split(/[。！？；\n]+/).map(s => s.trim()).filter(Boolean);
  const layeredDeSentences = sentences.filter(s => (s.match(/的/g) || []).length >= 4);
  if (layeredDeSentences.length) {
    const penalty = Math.min(12, layeredDeSentences.length * 4);
    addIssue(
      'humanizer-layered-de',
      'Humanizer-zh #26',
      'warning',
      penalty,
      `Found ${layeredDeSentences.length} sentence(s) with >= 4 stacked "的" modifiers; split or tighten clauses.`,
      layeredDeSentences.map(s => s.slice(0, 48))
    );
  }

  // 6. Humanizer-zh #8 & #21 — Em-dash overuse or straight ASCII quotes wrapping Chinese prose
  const emDashes = (proseText.match(/——/g) || []).length;
  const asciiQuotes = proseText.match(/"[^"\n]*[\u4e00-\u9fa5][^"\n]*"/g) || [];
  if (emDashes >= 3 || asciiQuotes.length > 0) {
    addIssue(
      'humanizer-punctuation-slop',
      'Humanizer-zh #8 / #21',
      'warning',
      5,
      `Punctuation tell detected (${emDashes} em-dashes, ${asciiQuotes.length} straight ASCII quotes around Chinese text).`,
      asciiQuotes.slice(0, 4)
    );
  }

  // 7. Humanizer-zh #19 — Decorative inline bolding in body text
  if (inlineBoldCount >= 4) {
    addIssue(
      'humanizer-inline-bold',
      'Humanizer-zh #19',
      'warning',
      10,
      `Detected ${inlineBoldCount} inline bold markers/tags in body text; human engineering resumes keep body copy regular weight.`,
      [`count=${inlineBoldCount}`]
    );
  } else if (inlineBoldCount >= 2) {
    addIssue(
      'humanizer-inline-bold',
      'Humanizer-zh #19',
      'warning',
      5,
      `Detected ${inlineBoldCount} inline bold markers/tags in body text; remove decorative bolding from body copy.`,
      [`count=${inlineBoldCount}`]
    );
  }

  // 8. Humanizer-zh #20 — Robotic colon subheadings on bullets
  let colonSubheadingCount = 0;
  const colonExamples = [];
  for (const b of allBullets) {
    if (/^[\u4e00-\u9fa5A-Za-z0-9/+#、与及和（）()\s-]{2,14}[：:]/.test(b)) {
      colonSubheadingCount += 1;
      if (colonExamples.length < 4) colonExamples.push(b.slice(0, 22));
    }
  }
  if (colonSubheadingCount >= 6) {
    addIssue(
      'humanizer-colon-subheading',
      'Humanizer-zh #20',
      'warning',
      10,
      `Detected ${colonSubheadingCount} bullets starting with robotic "Label：" prefixes; use direct engineering sentences.`,
      colonExamples
    );
  } else if (colonSubheadingCount >= 4) {
    addIssue(
      'humanizer-colon-subheading',
      'Humanizer-zh #20',
      'warning',
      5,
      `Detected ${colonSubheadingCount} bullets starting with "Label：" prefixes; rewrite into direct engineering sentences.`,
      colonExamples
    );
  }

  // 9. Humanizer-zh #4 / #16 / #22 / #30 / #31 — Filler phrases & clichés
  const fillerHits = proseText.match(/随着.{1,15}的发展|在.{1,15}背景下|综上所述|希望这对|善用\s*AI\s*工具|充满热情|以结果为导向|团队荣誉感强|精通一切|深厚的行业背景|现场奔波/g) || [];
  if (fillerHits.length) {
    const uniqueFillers = [...new Set(fillerHits)];
    const penalty = Math.min(24, uniqueFillers.length * 8);
    addIssue(
      'humanizer-filler-cliche',
      'Humanizer-zh #4 / #16 / #30 / #31',
      'warning',
      penalty,
      `Found ${uniqueFillers.length} AI filler/cliché phrase(s): ${uniqueFillers.join(', ')}.`,
      uniqueFillers
    );
  }

  // 10. career-ops recruiter-side.md — Weak passive ownership, unquantified projects, repeated credentials
  const weakPassiveBullets = allBullets.filter(b => /^(?:参与|协助|帮忙)/.test(b.replace(/^[^：:]{1,14}[：:]/, '').trim()));
  if (weakPassiveBullets.length >= 2) {
    addIssue(
      'recruiter-weak-ownership',
      'career-ops recruiter-side.md',
      'warning',
      6,
      `Found ${weakPassiveBullets.length} bullets starting with weak passive verbs (参与/协助/帮忙); state concrete ownership and deliverables.`,
      weakPassiveBullets.map(b => b.slice(0, 32))
    );
  }

  if (projectCards.length > 0) {
    const quantifiedProjects = projectCards.filter(p => METRIC_RE.test(p.text)).length;
    const ratio = quantifiedProjects / projectCards.length;
    if (ratio < 0.6) {
      addIssue(
        'recruiter-weak-proof',
        'career-ops recruiter-side.md',
        'warning',
        10,
        `Only ${quantifiedProjects}/${projectCards.length} projects contain concrete metrics/hardware specs (< 60%); add real test evidence.`,
        []
      );
    }
  }

  const repeatedTokens = [];
  for (const tok of ['CET-6', 'C1', '蓝桥杯']) {
    const escapedTok = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const hits = (fullText.match(new RegExp(escapedTok, 'gi')) || []).length;
    if (hits >= 3) repeatedTokens.push(`${tok}x${hits}`);
  }
  if (repeatedTokens.length) {
    addIssue(
      'repeated-credential-spam',
      'career-ops / ResumeSample',
      'warning',
      6,
      `Credential token(s) repeated >= 3 times (${repeatedTokens.join(', ')}); state each credential once.`,
      repeatedTokens
    );
  }

  const score = Math.max(0, Math.min(100, 100 - deduction));
  const minScore = Number(opts.minScore ?? 90);
  const criticalCount = issues.filter(i => i.severity === 'critical').length;
  const aiRiskLevel = score >= 90 && criticalCount === 0 ? 'low' : (score >= 75 ? 'medium' : 'high');
  const pass = score >= minScore && criticalCount === 0;

  return {
    pass,
    minScore,
    score,
    grade: gradeFor(score),
    aiRiskLevel,
    sources: SOURCES,
    stats: {
      bulletCount: allBullets.length,
      projectCount: projectCards.length,
      inlineBoldCount,
      colonSubheadingCount,
      aiVocabHits: buzzwordHits.length,
    },
    issues,
  };
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    console.log('Usage: node audit-content.mjs <cv.html|resume-data.json> [--min-score 90] [--json]');
    process.exit(0);
  }

  let target = null;
  let minScore = 90;
  let asJson = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--min-score' && args[i + 1]) minScore = Number(args[++i]);
    else if (args[i] === '--json') asJson = true;
    else if (!args[i].startsWith('-')) target = args[i];
  }

  if (!target || !existsSync(resolve(target))) {
    console.error(`Error: file not found: ${target}`);
    process.exit(1);
  }

  const abs = resolve(target);
  const raw = readFileSync(abs, 'utf8');
  const input = extname(abs).toLowerCase() === '.json' ? JSON.parse(raw) : raw;
  const result = auditResumeContent(input, { minScore });

  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`Content Audit Score: ${result.score}/100 (Grade ${result.grade} | AI Risk: ${result.aiRiskLevel}) | Pass: ${result.pass}`);
    console.log(`Sources: ${result.sources.join(' | ')}`);
    for (const iss of result.issues) {
      console.log(`  [${iss.severity}] (${iss.id} | ${iss.source}) ${iss.message}`);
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
