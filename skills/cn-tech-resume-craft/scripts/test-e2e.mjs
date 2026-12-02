#!/usr/bin/env node

/**
 * test-e2e.mjs — Closed-loop end-to-end verification suite for cn-tech-resume-craft.
 *
 * Covers:
 *   1. Skill spec, onboarding prompt, real-browser reuse guardrails, & link integrity
 *   2. Zero-PII open-source hygiene audit
 *   3. Mode 1 (boss-cn) full build -> ATS/HR 100/100 -> career-ops cross-check -> editor -> 2-3p PDF
 *   4. Mode 2 (bigtech-us) full build -> ATS/HR 100/100 -> career-ops cross-check -> editor -> exact 1p PDF
 *   5. Negative RED tests (invalid JSON, ATS layout traps, boss-cn & bigtech-us HR red flags)
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildAllFromFile } from './build-resume.mjs';
import { auditResumeHtml } from './score-resume.mjs';
import { auditResumeContent } from './audit-content.mjs';
import { exportPdf } from './export-pdf.mjs';
import { compareSemver, readLocalManifest } from './update-skill.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SKILL_ROOT = resolve(__dirname, '..');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`✅ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`❌ FAIL: ${name}\n   ${err.message}`);
    failed++;
  }
}

function walkFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === '.git' || entry === 'node_modules') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

const workTmp = mkdtempSync(join(tmpdir(), 'cn-resume-e2e-'));

try {
  // 1. Skill spec, onboarding, browser-reuse rule & relative link integrity
  test('1. SKILL.md frontmatter, onboarding UX, browser-reuse rule & links', () => {
    const skillMd = readFileSync(join(SKILL_ROOT, 'SKILL.md'), 'utf8');
    const fmMatch = skillMd.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    assert.ok(fmMatch, 'SKILL.md must start with YAML frontmatter');
    const fm = fmMatch[1];
    assert.match(fm, /^name:\s*cn-tech-resume-craft$/m, 'name must be cn-tech-resume-craft');
    assert.match(fm, /^description:\s*Use when\b/m, 'description must start with "Use when"');
    assert.ok(!/^globs:\s*\[/m.test(fm), 'Must not contain YAML globs array');
    assert.ok(fm.length <= 1024, 'Frontmatter exceeds 1024 chars');

    // Onboarding, dual-mode, browser-reuse, relevance & pagination checks
    assert.ok(skillMd.includes('Stage 0'), 'Missing Stage 0 guided onboarding');
    assert.ok(skillMd.includes('boss-cn') && skillMd.includes('bigtech-us'), 'Missing dual-mode options');
    assert.ok(/默认/.test(skillMd), 'Missing default mode indication');
    assert.ok(/打分/.test(skillMd), 'Missing scoring assurance in onboarding');
    assert.ok(skillMd.includes('already-running real browser') || skillMd.includes('正在使用的真实浏览器'), 'Missing real-browser reuse rule');
    assert.ok(skillMd.includes('start chrome') && /NEVER launch ANY new Chrome/i.test(skillMd), 'Missing hard-stop ban on launching new/profile-less Chrome/Edge');
    assert.ok(skillMd.includes('必须内联输出') && skillMd.includes('严禁只发一个文件路径或链接'), 'Missing inline copyable prompt requirement');
    assert.ok(skillMd.includes('先干活、再补缺') && skillMd.includes('项目反推专业技能'), 'Missing sparse-input project-driven skill mining & trait drafting rules');
    assert.ok(/NEVER bypass/i.test(skillMd) && skillMd.includes('--custom-css') && skillMd.includes('--wrap-html'), 'Missing never-bypass / --custom-css / --wrap-html rule');
    assert.ok(skillMd.includes('evaluate_script') && skillMd.includes('getComputedStyle'), 'Missing F12 DOM/CSS reverse-engineering instructions');
    assert.ok(skillMd.includes('扬长避短') && skillMd.includes('educationPosition'), 'Missing adaptive strengths-first layout rule');
    assert.ok(skillMd.includes('岗位相关性三档斟酌法则'), 'Missing relevance 3-tier rule');
    assert.ok(skillMd.includes('NOT a single long screenshot'), 'Missing non-long-screenshot pagination note');

    const linkMatches = [...skillMd.matchAll(/\[[^\]]+\]\((\.\/[^)]+)\)/g)];
    assert.ok(linkMatches.length >= 3, 'Expected relative links in SKILL.md');
    for (const m of linkMatches) {
      const target = resolve(SKILL_ROOT, m[1]);
      assert.ok(existsSync(target), `Broken relative link in SKILL.md: ${m[1]}`);
    }
  });

  // 2. Zero-PII open-source hygiene audit
  test('2. Zero-PII open-source audit across skill directory', () => {
    const forbidden = [
      '\u848b\u6bc5\u8f89',
      '135' + '-9265-' + '4147',
      '13592' + '654147',
      'hellojyh' + '0506@',
      '\u8bb8\u660c\u5b66\u9662',
      '198.185.' + '149.158',
    ];
    const files = walkFiles(SKILL_ROOT);
    assert.ok(files.length >= 9, 'Expected at least 9 files in skill');
    for (const f of files) {
      const content = readFileSync(f, 'utf8');
      for (const token of forbidden) {
        assert.ok(!content.includes(token), `PII leak found in ${f}`);
      }
    }
  });

  // 3. Mode 1 (boss-cn) full closed loop
  const sampleBoss = join(SKILL_ROOT, 'examples', 'sample-resume.json');
  const bossOutDir = join(workTmp, 'out-boss');
  let builtBoss;

  test('3a. Mode 1 (boss-cn) generates 3 synced deliverables with clean code style & Canva icons', () => {
    builtBoss = buildAllFromFile(sampleBoss, bossOutDir);
    assert.equal(builtBoss.mode, 'boss-cn');
    assert.ok(existsSync(builtBoss.purePath));
    assert.ok(existsSync(builtBoss.editorPath));
    assert.ok(existsSync(builtBoss.textPath));
    const pureHtml = readFileSync(builtBoss.purePath, 'utf8');
    const codeCssMatch = pureHtml.match(/\bcode\s*\{([^}]*)\}/);
    assert.ok(codeCssMatch, 'Missing code CSS block in boss-cn');
    assert.ok(codeCssMatch[1].includes('background: transparent'), 'boss-cn code must have background: transparent');
    assert.ok(!codeCssMatch[1].includes('#f3f4f6') && !codeCssMatch[1].includes('#f5f5f5'), 'boss-cn code must not render gray box background');
    assert.ok(pureHtml.includes('个人信息') && pureHtml.includes('Personal information'), 'boss-cn missing 个人信息 header');
    assert.ok(pureHtml.includes('<svg class="info-icon"') && pureHtml.includes('aria-hidden="true"'), 'boss-cn missing inline monochrome SVG contact icons');
    const bodyMatch = pureHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    assert.ok(bodyMatch, 'Missing body in boss-cn pure HTML');
    const inlineBoldMatches = [...bodyMatch[1].matchAll(/<(?:p|li)\b[^>]*>[\s\S]*?<(?:strong|b)\b[\s\S]*?<\/(?:p|li)>/gi)];
    assert.equal(inlineBoldMatches.length, 0, `boss-cn body must not contain inline bold tags inside <p>/<li>, found ${inlineBoldMatches.length}`);
  });

  test('3b. Mode 1 (boss-cn) scores 100/100 Grade A with 0 ATS/HR issues & 100% keywords', () => {
    const pureHtml = readFileSync(builtBoss.purePath, 'utf8');
    const res = auditResumeHtml(pureHtml, {
      mode: 'boss-cn',
      keywords: 'C#,WinForm,WPF,VisionPro,Halcon,VisionMaster,Modbus,TCP,PLC,九点标定,亚像素,深度学习,OCR',
      minScore: 95,
    });
    assert.equal(res.ats.score, 100, `ATS ${res.ats.score}: ${JSON.stringify(res.ats.issues)}`);
    assert.equal(res.ats.grade, 'A');
    assert.equal(res.ats.issues.length, 0);
    assert.equal(res.hrAudit.criticalCount, 0);
    assert.equal(res.hrAudit.warningCount, 0, `HR warnings: ${JSON.stringify(res.hrAudit.issues)}`);
    assert.equal(res.keywordCoverage.percent, 100);
    assert.equal(res.pass, true);
  });

  const careerOpsAts = 'D:\\career-ops\\verify-ats.mjs';
  if (existsSync(careerOpsAts)) {
    test('3c. Mode 1 cross-verify with D:\\career-ops\\verify-ats.mjs (100/100 A)', () => {
      const proc = spawnSync(process.execPath, [careerOpsAts, builtBoss.purePath, '--min-score', '95', '--json'], {
        encoding: 'utf8',
      });
      assert.equal(proc.status, 0, `career-ops failed: ${proc.stderr || proc.stdout}`);
      const parsed = JSON.parse(proc.stdout);
      assert.equal(parsed.score, 100);
      assert.equal(parsed.grade, 'A');
      assert.equal(parsed.issues.length, 0);
    });
  }

  test('3d. Mode 1 editor pagination/controls, working A-/A+ & line-height overrides, & clean export passes 100/100', () => {
    const editorHtml = readFileSync(builtBoss.editorPath, 'utf8');
    for (const token of [
      'id="pageGuides"',
      'id="pageBadge"',
      'id="saveStatus"',
      'id="btnFontDec"',
      'id="btnFontInc"',
      'id="btnLineHeight"',
      'id="btnTogglePhoto"',
      'addEventListener(\'paste\'',
      'closest(\'a\')',
      'window.confirm(',
      'indexedDB',
      'createElement(\'canvas\')',
      'beforeunload',
      'visibilitychange',
    ]) {
      assert.ok(editorHtml.includes(token), `Missing editor capability: ${token}`);
    }
    const pureHtml = readFileSync(builtBoss.purePath, 'utf8');
    assert.ok(!pureHtml.includes('姓名：林辰'), 'Duplicate name row should not appear in boss-cn contact block');

    const scriptMatch = editorHtml.match(/<script>([\s\S]*?)<\/script>/i);
    assert.ok(scriptMatch, 'Editor HTML missing <script>');
    const scriptBody = scriptMatch[1];
    assert.ok(!scriptBody.includes('(html,s*bodys*{'), 'Broken single-escaped regex detected in emitted JS');
    assert.ok(scriptBody.includes('collectAtomicPrintBlocks') && scriptBody.includes('pageLimit') && scriptBody.includes('breakTops'), 'Missing block-aware print pagination simulator in editor JS');
    assert.ok(scriptBody.includes('upsertTypographyOverrides'), 'Missing upsertTypographyOverrides in editor JS');

    const jsPath = join(workTmp, 'editor-boss.js');
    writeFileSync(jsPath, scriptBody, 'utf8');
    const chk = spawnSync(process.execPath, ['--check', jsPath], { encoding: 'utf8' });
    assert.equal(chk.status, 0, `Editor JS syntax error: ${chk.stderr}`);

    const coreCssMatch = editorHtml.match(/<style id="cv-core-style">([\s\S]*?)<\/style>/i);
    assert.ok(coreCssMatch, 'Missing #cv-core-style');

    // Functional regression check: execute emitted upsertTypographyOverrides for A-/A+ & line-height
    const fnMatch = scriptBody.match(/function upsertTypographyOverrides\(\)\s*\{[\s\S]*?\n\s{6}\}/);
    assert.ok(fnMatch, 'Could not extract upsertTypographyOverrides function');
    const coreStyleSim = { textContent: coreCssMatch[1] };
    const updater = new Function('coreStyle', 'getFont', 'getLine', `${fnMatch[0].replace(/currentFontPt/g, 'getFont()').replace(/currentLineHeight/g, 'getLine()')}; upsertTypographyOverrides();`);
    updater(coreStyleSim, () => 9.1, () => 1.42);
    assert.ok(coreStyleSim.textContent.includes('font-size: 9.1pt; line-height: 1.42;'), 'Updated font-size 9.1pt & line-height 1.42 missing');
    updater(coreStyleSim, () => 8.9, () => 1.48);
    assert.equal((coreStyleSim.textContent.match(/@editor-overrides/g) || []).length, 2, 'Should replace existing override markers rather than duplicating');
    assert.ok(coreStyleSim.textContent.includes('font-size: 8.9pt; line-height: 1.48;'), 'Second override update failed');

    // Verify clean export sanitization logic strips photoSlot id/title/点击替换
    assert.ok(scriptBody.includes("if (photoEl.id === 'photoSlot') photoEl.removeAttribute('id')"), 'Missing photoSlot id cleanup in clean HTML export');
    assert.ok(scriptBody.includes("photoEl.removeAttribute('title')"), 'Missing editor title cleanup in clean HTML export');

    const cvRootMatch = editorHtml.match(/<div class="cv-page" id="cvRoot"[\s\S]*?<\/div>\s*<\/div>\s*<script>/i);
    assert.ok(cvRootMatch);
    const cvCleaned = cvRootMatch[0]
      .replace(/<\/div>\s*<script>[\s\S]*$/i, '')
      .replace(/\s+id="cvRoot"\s+contenteditable="true"\s+spellcheck="false"/i, '')
      .replace(/\s+contenteditable="false"/gi, '')
      .replace(/\s+id="photoSlot"/gi, '')
      .replace(/\s+title="点击或用上方按钮替换证件照"/gi, '');
    const simulatedExport = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><style>${coreStyleSim.textContent}</style></head><body>${cvCleaned}</body></html>`;
    assert.ok(!simulatedExport.includes('id="photoSlot"'), 'Exported pure HTML must not retain id="photoSlot"');
    const res = auditResumeHtml(simulatedExport, { mode: 'boss-cn', minScore: 95 });
    assert.equal(res.ats.score, 100);
    assert.equal(res.ats.issues.length, 0);
  });

  test('3e. Mode 1 PDF exports cleanly as 2-3 A4 pages', () => {
    const outPdf = join(workTmp, 'boss-out.pdf');
    const pdfRes = exportPdf(builtBoss.purePath, outPdf);
    assert.equal(pdfRes.ok, true);
    assert.ok(pdfRes.bytes > 100000);
    assert.ok(pdfRes.pages >= 2 && pdfRes.pages <= 3, `Expected 2-3 pages, got ${pdfRes.pages}`);
  });

  test('3f. Universal --wrap-html wraps arbitrary F12 custom HTML into live editor & passes 100/100 ATS', () => {
    const customHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>机器视觉工程师-林辰-F12自定义模板</title>
  <style>
    @page { size: A4; margin: 11mm 13mm; }
    body { font-family: 'Source Han Sans SC', 'Microsoft YaHei', Arial, sans-serif; font-size: 9.4pt; line-height: 1.48; color: #222; }
    .cv-page { width: 210mm; margin: 0 auto; padding: 11mm 13mm; background: #fff; }
    .f12-banner { background: #39496a; color: #fff; padding: 8px 16px; clip-path: polygon(0 0, 100% 0, 97% 100%, 3% 100%); margin-bottom: 10px; }
    .cv-photo-slot { width: 24mm; height: 32mm; border: 1px solid #ccc; }
  </style>
</head>
<body>
  <div class="cv-page">
    <div class="f12-banner"><h1>林辰 — 机器视觉工程师</h1></div>
    <div class="contact-section">
      <p>手机：138-0013-8000 ｜ 邮箱：<a href="mailto:linchen_dev@163.com">linchen_dev@163.com</a></p>
      <div class="cv-photo-slot">一寸证件照<br>替换区</div>
    </div>
    <section class="section">
      <h2 class="section-title"><svg width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="5" fill="#39496a"/></svg> 核心摘要 Summary</h2>
      <p>专注 2D 工业视觉测量、定位引导与 C# 上位机系统集成落地。</p>
    </section>
    <section class="section">
      <h2 class="section-title">专业技能 Skills</h2>
      <ul><li>熟练掌握 VisionPro、Halcon、VisionMaster 与 C# WPF/WinForm 上位机并发开发，完成多光场成像选型、九点标定与 3000 次稳定性压测（99% 检出率，10ms 延时）。</li></ul>
    </section>
    <section class="section">
      <h2 class="section-title">项目经历 Projects</h2>
      <ul><li>PCB 飞拍引导分拣系统：5MP 全局快门 + 2000 PPR 编码器硬件触发，RSS 误差 0.103mm，节拍 ≥90 pcs/min。</li></ul>
    </section>
    <section class="section">
      <h2 class="section-title">工作经历 Experience</h2>
      <ul><li>某智能装备公司 ｜ 2024.09–2026.06：负责 3C 金属件与 PCB 飞拍引导系统集成落地，节拍 ≤1.1s，定位精度 ±0.03mm。</li></ul>
    </section>
    <section class="section">
      <h2 class="section-title">教育背景与证书 Education &amp; Certifications</h2>
      <p>某省属重点理工一本 ｜ 自动化 ｜ 2020.09–2024.06 ｜ CET-6 / C1 驾驶证</p>
    </section>
  </div>
</body>
</html>`;
    const customFile = join(workTmp, 'custom-f12.html');
    const wrapOutDir = join(workTmp, 'out-wrapped');
    writeFileSync(customFile, customHtml, 'utf8');

    const proc = spawnSync(
      process.execPath,
      [join(__dirname, 'build-resume.mjs'), '--wrap-html', customFile, '--mode', 'boss-cn', '--out-dir', wrapOutDir],
      { encoding: 'utf8' }
    );
    assert.equal(proc.status, 0, `--wrap-html failed: ${proc.stderr}`);
    const wrappedMeta = JSON.parse(proc.stdout);
    assert.equal(wrappedMeta.wrapped, true);
    const wrappedHtml = readFileSync(wrappedMeta.editorPath, 'utf8');

    // Preserves custom template visual elements + adds full editor controls
    assert.ok(wrappedHtml.includes('f12-banner') && wrappedHtml.includes('#39496a') && wrappedHtml.includes('<svg'), 'Custom CSS/SVG lost during --wrap-html');
    for (const tok of ['id="cvRoot" contenteditable="true"', 'id="btnPhoto"', 'id="btnTogglePhoto"', 'id="btnFontDec"', 'id="btnFontInc"', 'id="btnLineHeight"', 'collectAtomicPrintBlocks', 'upsertTypographyOverrides']) {
      assert.ok(wrappedHtml.includes(tok), `Wrapped editor missing ${tok}`);
    }

    const wScript = wrappedHtml.match(/<script>([\s\S]*?)<\/script>/i);
    assert.ok(wScript);
    const wJsPath = join(workTmp, 'editor-wrapped.js');
    writeFileSync(wJsPath, wScript[1], 'utf8');
    const wChk = spawnSync(process.execPath, ['--check', wJsPath], { encoding: 'utf8' });
    assert.equal(wChk.status, 0, `Wrapped editor JS syntax error: ${wChk.stderr}`);

    // Pure input passes 100/100 on score-resume + career-ops
    const pureAudit = auditResumeHtml(customHtml, { mode: 'boss-cn', minScore: 95 });
    assert.equal(pureAudit.ats.score, 100, `Wrapped source ATS ${pureAudit.ats.score}: ${JSON.stringify(pureAudit.ats.issues)}`);
    if (existsSync(careerOpsAts)) {
      const cProc = spawnSync(process.execPath, [careerOpsAts, customFile, '--min-score', '95', '--json'], { encoding: 'utf8' });
      assert.equal(cProc.status, 0, `career-ops failed on custom HTML: ${cProc.stderr || cProc.stdout}`);
      const cParsed = JSON.parse(cProc.stdout);
      assert.equal(cParsed.score, 100);
    }
  });

  test('3g. --custom-css injects into pure & editor HTML, and educationPosition/experiencePosition top ordering works', () => {
    const customCssPath = join(workTmp, 'custom-override.css');
    writeFileSync(customCssPath, '/* CUSTOM-MARKER */ .cv-name { letter-spacing: 3px; }', 'utf8');

    const adaptiveData = JSON.parse(readFileSync(sampleBoss, 'utf8'));
    adaptiveData.theme = {
      ...(adaptiveData.theme || {}),
      educationPosition: 'top',
      experiencePosition: 'top',
      experienceTitle: '工作经历',
    };
    const adaptiveJsonPath = join(workTmp, 'adaptive.json');
    writeFileSync(adaptiveJsonPath, JSON.stringify(adaptiveData, null, 2), 'utf8');

    const outDir = join(workTmp, 'out-custom');
    const customProc = spawnSync(
      process.execPath,
      [join(__dirname, 'build-resume.mjs'), adaptiveJsonPath, '--custom-css', customCssPath, '--out-dir', outDir],
      { encoding: 'utf8' }
    );
    assert.equal(customProc.status, 0, `build-resume --custom-css failed: ${customProc.stderr}`);
    const built = JSON.parse(customProc.stdout);
    const pureHtml = readFileSync(built.purePath, 'utf8');
    const editorHtml = readFileSync(built.editorPath, 'utf8');
    assert.ok(pureHtml.includes('CUSTOM-MARKER'), 'Custom CSS missing from pure HTML');
    assert.ok(editorHtml.includes('CUSTOM-MARKER'), 'Custom CSS missing from interactive editor HTML');

    const eduIdx = pureHtml.indexOf('教育背景与荣誉资质');
    const expIdx = pureHtml.indexOf('工作经历');
    const projIdx = pureHtml.indexOf('项目经历');
    assert.ok(eduIdx > 0 && expIdx > eduIdx && projIdx > expIdx, `Expected Education (${eduIdx}) -> Work Experience (${expIdx}) -> Projects (${projIdx})`);
  });

  test('3h. Mode 1 passes open-source audit-content.mjs CLI & API with 100/100 low AI risk', () => {
    const jsonAudit = auditResumeContent(readFileSync(sampleBoss, 'utf8'), { minScore: 95 });
    assert.equal(jsonAudit.score, 100, `JSON content audit ${jsonAudit.score}: ${JSON.stringify(jsonAudit.issues)}`);
    assert.equal(jsonAudit.aiRiskLevel, 'low');
    assert.equal(jsonAudit.issues.length, 0);

    const cliProc = spawnSync(process.execPath, [join(__dirname, 'audit-content.mjs'), builtBoss.purePath, '--min-score', '95', '--json'], {
      encoding: 'utf8',
    });
    assert.equal(cliProc.status, 0, `audit-content CLI failed: ${cliProc.stderr || cliProc.stdout}`);
    const parsed = JSON.parse(cliProc.stdout);
    assert.equal(parsed.score, 100);
    assert.equal(parsed.aiRiskLevel, 'low');
    assert.equal(parsed.issues.length, 0);
  });

  // 4. Mode 2 (bigtech-us) full closed loop
  const sampleBigTech = join(SKILL_ROOT, 'examples', 'sample-resume-bigtech.json');
  const bigTechOutDir = join(workTmp, 'out-bigtech');
  let builtBigTech;

  test('4a. Mode 2 (bigtech-us) generates 3 synced deliverables without photo, gray boxes, or self-eval', () => {
    builtBigTech = buildAllFromFile(sampleBigTech, bigTechOutDir, 'bigtech-us');
    assert.equal(builtBigTech.mode, 'bigtech-us');
    const pureHtml = readFileSync(builtBigTech.purePath, 'utf8');
    const codeCssMatch = pureHtml.match(/\bcode\s*\{([^}]*)\}/);
    assert.ok(codeCssMatch, 'Missing code CSS block in bigtech-us');
    assert.ok(codeCssMatch[1].includes('background: transparent'), 'bigtech-us code must have background: transparent');
    assert.ok(!codeCssMatch[1].includes('#f5f5f5') && !codeCssMatch[1].includes('#f3f4f6'), 'bigtech-us code must not render gray box background');
    assert.ok(!pureHtml.includes('一寸证件照'), 'bigtech-us must not render ID photo slot');
    assert.ok(!pureHtml.includes('自我评价'), 'bigtech-us must omit Self-evaluation by default');
    const bodyMatch = pureHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    assert.ok(bodyMatch, 'Missing body in bigtech-us pure HTML');
    const inlineBoldMatches = [...bodyMatch[1].matchAll(/<(?:p|li)\b[^>]*>[\s\S]*?<(?:strong|b)\b[\s\S]*?<\/(?:p|li)>/gi)];
    assert.equal(inlineBoldMatches.length, 0, `bigtech-us body must not contain inline bold tags inside <p>/<li>, found ${inlineBoldMatches.length}`);
    const editorHtml = readFileSync(builtBigTech.editorPath, 'utf8');
    assert.ok(!editorHtml.includes('id="btnPhoto"'), 'bigtech-us editor should omit photo upload button');
  });

  test('4b. Mode 2 (bigtech-us) scores 100/100 Grade A with 0 ATS/HR issues', () => {
    const pureHtml = readFileSync(builtBigTech.purePath, 'utf8');
    const res = auditResumeHtml(pureHtml, {
      mode: 'bigtech-us',
      keywords: 'C#,WPF,WinForm,VisionPro,Halcon,VisionMaster,Modbus,TCP,PLC,九点标定,亚像素',
      minScore: 95,
    });
    assert.equal(res.ats.score, 100, `ATS ${res.ats.score}: ${JSON.stringify(res.ats.issues)}`);
    assert.equal(res.ats.grade, 'A');
    assert.equal(res.ats.issues.length, 0);
    assert.equal(res.hrAudit.criticalCount, 0);
    assert.equal(res.hrAudit.warningCount, 0, `BigTech HR warnings: ${JSON.stringify(res.hrAudit.issues)}`);
    assert.equal(res.keywordCoverage.percent, 100);
    assert.equal(res.pass, true);
  });

  if (existsSync(careerOpsAts)) {
    test('4c. Mode 2 cross-verify with D:\\career-ops\\verify-ats.mjs (100/100 A)', () => {
      const proc = spawnSync(process.execPath, [careerOpsAts, builtBigTech.purePath, '--min-score', '95', '--json'], {
        encoding: 'utf8',
      });
      assert.equal(proc.status, 0, `career-ops failed: ${proc.stderr || proc.stdout}`);
      const parsed = JSON.parse(proc.stdout);
      assert.equal(parsed.score, 100);
      assert.equal(parsed.grade, 'A');
      assert.equal(parsed.issues.length, 0);
    });
  }

  test('4d. Mode 2 PDF exports cleanly as EXACTLY 1 A4 page & typography override works', () => {
    const editorHtml = readFileSync(builtBigTech.editorPath, 'utf8');
    const scriptMatch = editorHtml.match(/<script>([\s\S]*?)<\/script>/i);
    const coreCssMatch = editorHtml.match(/<style id="cv-core-style">([\s\S]*?)<\/style>/i);
    assert.ok(scriptMatch && coreCssMatch);
    const fnMatch = scriptMatch[1].match(/function upsertTypographyOverrides\(\)\s*\{[\s\S]*?\n\s{6}\}/);
    assert.ok(fnMatch);
    const coreStyleSim = { textContent: coreCssMatch[1] };
    const updater = new Function('coreStyle', 'getFont', 'getLine', `${fnMatch[0].replace(/currentFontPt/g, 'getFont()').replace(/currentLineHeight/g, 'getLine()')}; upsertTypographyOverrides();`);
    updater(coreStyleSim, () => 8.4, () => 1.32);
    assert.ok(coreStyleSim.textContent.includes('font-size: 8.4pt; line-height: 1.32;'), 'Mode 2 typography override failed');

    const outPdf = join(workTmp, 'bigtech-out.pdf');
    const pdfRes = exportPdf(builtBigTech.purePath, outPdf);
    assert.equal(pdfRes.ok, true);
    assert.ok(pdfRes.bytes > 80000);
    assert.equal(pdfRes.pages, 1, `Expected strictly 1 page for bigtech-us, got ${pdfRes.pages}`);
  });

  test('4e. Mode 2 passes open-source audit-content.mjs with 100/100 low AI risk', () => {
    const res = auditResumeContent(readFileSync(sampleBigTech, 'utf8'), { minScore: 95 });
    assert.equal(res.score, 100, `BigTech content audit ${res.score}: ${JSON.stringify(res.issues)}`);
    assert.equal(res.aiRiskLevel, 'low');
    assert.equal(res.issues.length, 0);

    const htmlRes = auditResumeContent(readFileSync(builtBigTech.purePath, 'utf8'), { minScore: 95 });
    assert.equal(htmlRes.score, 100);
    assert.equal(htmlRes.aiRiskLevel, 'low');
  });

  // 5. Negative RED tests
  test('5a. build-resume.mjs rejects invalid JSON, invalid mode, & missing --wrap-html file with non-zero exit', () => {
    const badJsonPath = join(workTmp, 'bad.json');
    writeFileSync(badJsonPath, '{"name": ""}', 'utf8');
    const r1 = spawnSync(process.execPath, [join(__dirname, 'build-resume.mjs'), badJsonPath], { encoding: 'utf8' });
    assert.notEqual(r1.status, 0);

    const r2 = spawnSync(process.execPath, [join(__dirname, 'build-resume.mjs'), sampleBoss, '--mode', 'unknown'], { encoding: 'utf8' });
    assert.notEqual(r2.status, 0);

    const r3 = spawnSync(process.execPath, [join(__dirname, 'build-resume.mjs'), '--wrap-html', join(workTmp, 'nonexistent.html')], { encoding: 'utf8' });
    assert.notEqual(r3.status, 0);
  });

  test('5b. score-resume.mjs catches ATS layout/hidden-text violations', () => {
    const badAtsHtml = `<!DOCTYPE html><html><head><title>Bad</title>
      <style>body{font-family:Comic Sans MS;display:none;} .x{position:absolute;}</style></head>
      <body><table><tr><td>张三</td></tr></table></body></html>`;
    const res = auditResumeHtml(badAtsHtml, { minScore: 70 });
    assert.equal(res.pass, false);
    const ids = new Set(res.ats.issues.map(i => i.id));
    for (const id of ['text-layer', 'layout-tables', 'absolute-positioning', 'hidden-text', 'charset', 'fonts']) {
      assert.ok(ids.has(id), `Expected ATS issue ${id}`);
    }
  });

  test('5c. score-resume.mjs catches boss-cn HR red flags & bigtech-us mode warnings', () => {
    const badHrHtml = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><style>body{font-family:Arial;}</style></head>
      <body>
        <h2 class="section-title">工作经历 Experience</h2>
        <h2 class="section-title">专业技能 Skills</h2>
        <h2 class="section-title">教育背景 Education</h2>
        <h2 class="section-title">自我评价 Self-evaluation</h2>
        <p>姓名：张三 出生年月：2004年5月 手机：13812345678 邮箱：zhangsan@gmail.com 意向城市：苏州</p>
        <p>期望薪资：15k 工作年限：2年 普通话二乙 一寸证件照替换区 全脱产 培训班 熟悉 OpenClash 和 现场调试，精通一切。CET-6 CET-6 CET-6。</p>
        <ul>
          <li><strong>光学选型：</strong>采用 <strong>相机</strong> 与 <strong>镜头</strong>。</li>
          <li><strong>算法开发：</strong>使用 <strong>算法</strong> 模块。</li>
          <li><strong>软件架构：</strong>采用多线程队列。</li>
          <li><strong>标定引导：</strong>完成九点标定。</li>
          <li><strong>现场调试：</strong>排查通信异常。</li>
          <li><strong>总结输出：</strong>沉淀方案手册。</li>
        </ul>
        <p>${'占位文本 '.repeat(60)}</p>
      </body></html>`;
    const badFile = join(workTmp, 'bad-hr.html');
    writeFileSync(badFile, badHrHtml, 'utf8');

    const pBoss = spawnSync(process.execPath, [join(__dirname, 'score-resume.mjs'), badFile, '--mode', 'boss-cn', '--json'], { encoding: 'utf8' });
    assert.equal(pBoss.status, 1);
    const bossIds = new Set(JSON.parse(pBoss.stdout).hrAudit.issues.map(i => i.id));
    for (const id of [
      'forbidden-header-fields', 'sensitive-terms', 'age-exposed', 'phone-unformatted',
      'gmail-domestic-risk', 'cliche-or-lowball', 'low-value-cert', 'bootcamp-phrasing',
      'placeholder-photo-slot', 'hardcoded-target-city', 'low-quantification',
      'ai-bold-spam', 'ai-colon-subheading-spam', 'repeated-credential-spam',
    ]) {
      assert.ok(bossIds.has(id), `Expected boss-cn HR check to catch ${id}`);
    }

    const pBigTech = spawnSync(process.execPath, [join(__dirname, 'score-resume.mjs'), badFile, '--mode', 'bigtech-us', '--json'], { encoding: 'utf8' });
    assert.equal(pBigTech.status, 1);
    const btIds = new Set(JSON.parse(pBigTech.stdout).hrAudit.issues.map(i => i.id));
    assert.ok(btIds.has('bigtech-photo-warning'));
    assert.ok(btIds.has('bigtech-self-eval-warning'));
    assert.ok(!btIds.has('gmail-domestic-risk'), 'bigtech-us should allow gmail.com');
  });

  test('5d. audit-content.mjs catches AI buzzwords, false contrast, 进行+动词, repeated openings & weak ownership', () => {
    const aiSlopJson = {
      name: '李四',
      targetRole: '机器视觉工程师',
      contact: { phone: '138-0013-8000', email: 'lisi@163.com', english: 'CET-6' },
      summary: '在工业自动化不断发展的背景下，不仅关注算法精度，更持续赋能客户业务痛点，实现全链路工程闭环与经验沉淀，而非简单调参。',
      skills: [
        { label: '能力一', detail: '熟练使用 C# 进行视觉算法搭建，保证代码兜底。' },
        { label: '能力二', detail: '熟练使用 Halcon 的高精度几何测量算子的稳定运行的复杂参数调试的工具。' },
        { label: '能力三', detail: '熟练使用 VisionPro。' },
        { label: '能力四', detail: '熟练使用 Python。' },
        { label: '能力五', detail: '熟练使用 OpenCV。' },
      ],
      projects: [
        {
          title: '视觉检测平台',
          bullets: [
            '**项目职责：**参与了视觉软件的日常维护。',
            '**核心成果：**协助完成了现场联调，效果显著。',
          ],
        },
      ],
      experience: [],
      education: { school: '某大学', period: '2020-2024', honors: 'CET-6 / CET-6' },
    };
    const res = auditResumeContent(aiSlopJson, { minScore: 90 });
    assert.equal(res.pass, false);
    assert.notEqual(res.aiRiskLevel, 'low');
    const ids = new Set(res.issues.map(i => i.id));
    for (const id of [
      'humanizer-ai-vocab',
      'humanizer-false-contrast',
      'humanizer-jinxing-verb',
      'humanizer-opening-repetition',
      'humanizer-layered-de',
      'humanizer-inline-bold',
      'humanizer-filler-cliche',
      'recruiter-weak-ownership',
      'recruiter-weak-proof',
      'repeated-credential-spam',
    ]) {
      assert.ok(ids.has(id), `Expected audit-content.mjs to catch ${id}, got ${JSON.stringify([...ids])}`);
    }
  });

  // 6. Versioning & update interface
  test('6. Version manifest consistency, CLI --version, and update-skill.mjs SemVer/dry-run checks', () => {
    const manifest = readLocalManifest();
    assert.match(manifest.version, /^\d+\.\d+\.\d+$/, 'version.json must hold 3-part SemVer');
    assert.ok(manifest.manifestUrl && manifest.releasesApiUrl, 'Missing remote update URLs in version.json');

    // Cross-check repo plugin manifests when running inside source repository
    const repoPluginPath = resolve(SKILL_ROOT, '..', '..', '.claude-plugin', 'plugin.json');
    const repoMarketPath = resolve(SKILL_ROOT, '..', '..', '.claude-plugin', 'marketplace.json');
    if (existsSync(repoPluginPath) && existsSync(repoMarketPath)) {
      const plugin = JSON.parse(readFileSync(repoPluginPath, 'utf8'));
      const market = JSON.parse(readFileSync(repoMarketPath, 'utf8'));
      assert.equal(plugin.version, manifest.version, 'plugin.json version mismatch');
      assert.equal(market.metadata.version, manifest.version, 'marketplace.json metadata.version mismatch');
      assert.equal(market.plugins[0].version, manifest.version, 'marketplace.json plugins[0].version mismatch');
    }

    // SemVer comparison
    assert.equal(compareSemver('1.2.0', '1.2.1'), -1);
    assert.equal(compareSemver('1.2.0', '1.2.0'), 0);
    assert.equal(compareSemver('2.0.0', '1.9.9'), 1);

    // CLI flags
    const bv = spawnSync(process.execPath, [join(__dirname, 'build-resume.mjs'), '--version'], { encoding: 'utf8' });
    assert.equal(bv.status, 0);
    assert.ok(bv.stdout.includes(`v${manifest.version}`));

    const uv = spawnSync(process.execPath, [join(__dirname, 'update-skill.mjs'), '--version'], { encoding: 'utf8' });
    assert.equal(uv.status, 0);
    assert.ok(uv.stdout.includes(`v${manifest.version}`));

    const uh = spawnSync(process.execPath, [join(__dirname, 'update-skill.mjs'), '--help'], { encoding: 'utf8' });
    assert.equal(uh.status, 0);

    const dry = spawnSync(process.execPath, [join(__dirname, 'update-skill.mjs'), '--apply', '--sync-all', '--dry-run', '--json'], { encoding: 'utf8' });
    assert.equal(dry.status, 0, `update-skill --dry-run failed: ${dry.stderr}`);
    const parsedDry = JSON.parse(dry.stdout);
    assert.equal(parsedDry.ok, true);
    assert.equal(parsedDry.dryRun, true);
    assert.ok(Array.isArray(parsedDry.targets) && parsedDry.targets.length >= 1);
  });
} finally {
  rmSync(workTmp, { recursive: true, force: true });
}

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
