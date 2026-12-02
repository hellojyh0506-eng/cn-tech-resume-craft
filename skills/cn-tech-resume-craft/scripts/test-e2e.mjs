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
    assert.ok(/NEVER bypass/i.test(skillMd) && skillMd.includes('--custom-css'), 'Missing never-bypass build-resume / --custom-css rule');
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

  test('3a. Mode 1 (boss-cn) generates 3 synced deliverables', () => {
    builtBoss = buildAllFromFile(sampleBoss, bossOutDir);
    assert.equal(builtBoss.mode, 'boss-cn');
    assert.ok(existsSync(builtBoss.purePath));
    assert.ok(existsSync(builtBoss.editorPath));
    assert.ok(existsSync(builtBoss.textPath));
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

  test('3d. Mode 1 editor pagination/controls, working A-/A+ & line-height regexes, & clean export passes 100/100', () => {
    const editorHtml = readFileSync(builtBoss.editorPath, 'utf8');
    for (const token of ['id="pageGuides"', 'id="pageBadge"', 'id="styleSelect"', 'id="btnFontDec"', 'id="btnFontInc"', 'id="btnLineHeight"', 'id="btnTogglePhoto"', 'addEventListener(\'paste\'', 'closest(\'a\')']) {
      assert.ok(editorHtml.includes(token), `Missing editor capability: ${token}`);
    }
    const pureHtml = readFileSync(builtBoss.purePath, 'utf8');
    assert.ok(!pureHtml.includes('姓名：林辰'), 'Duplicate name row should not appear in boss-cn contact block');

    const scriptMatch = editorHtml.match(/<script>([\s\S]*?)<\/script>/i);
    assert.ok(scriptMatch, 'Editor HTML missing <script>');
    const scriptBody = scriptMatch[1];
    assert.ok(!scriptBody.includes('(html,s*bodys*{'), 'Broken single-escaped font-size regex detected in emitted JS');
    assert.ok(scriptBody.includes('collectAtomicPrintBlocks') && scriptBody.includes('pageLimit') && scriptBody.includes('breakTops'), 'Missing block-aware print pagination simulator in editor JS');

    const fontReMatch = scriptBody.match(/coreStyle\.textContent\.replace\(\s*(\/[^/]+\/[a-z]*),\s*'\$1'\s*\+\s*currentFontPt/);
    const lineReMatch = scriptBody.match(/coreStyle\.textContent\.replace\(\s*(\/[^/]+\/[a-z]*),\s*'\$1'\s*\+\s*currentLineHeight/);
    assert.ok(fontReMatch && lineReMatch, 'Missing font-size or line-height regex in emitted script');

    const jsPath = join(workTmp, 'editor-boss.js');
    writeFileSync(jsPath, scriptBody, 'utf8');
    const chk = spawnSync(process.execPath, ['--check', jsPath], { encoding: 'utf8' });
    assert.equal(chk.status, 0, `Editor JS syntax error: ${chk.stderr}`);

    const coreCssMatch = editorHtml.match(/<style id="cv-core-style">([\s\S]*?)<\/style>/i);
    assert.ok(coreCssMatch, 'Missing #cv-core-style');

    // Functional regression check: executing emitted regexes MUST mutate font-size and line-height
    const fontRe = eval(fontReMatch[1]);
    const lineRe = eval(lineReMatch[1]);
    const mutatedFont = coreCssMatch[1].replace(fontRe, '$19.1pt');
    assert.notEqual(mutatedFont, coreCssMatch[1], 'applyFontSize regex failed to update font-size in #cv-core-style');
    assert.ok(/html,\s*body\s*\{[\s\S]*?font-size:\s*9\.1pt/i.test(mutatedFont), 'Updated font-size 9.1pt missing after replacement');
    const mutatedLine = mutatedFont.replace(lineRe, '$11.42');
    assert.notEqual(mutatedLine, mutatedFont, 'applyLineHeight regex failed to update line-height in #cv-core-style');
    assert.ok(/html,\s*body\s*\{[\s\S]*?line-height:\s*1\.42/i.test(mutatedLine), 'Updated line-height 1.42 missing after replacement');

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
    const simulatedExport = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><style>${coreCssMatch[1]}</style></head><body>${cvCleaned}</body></html>`;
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

  test('3f. All boss-cn style presets (canva-bw, canva-blue, navy-exec, slate-tech) pass 100/100 Grade A', () => {
    for (const styleName of ['canva-bw', 'canva-blue', 'navy-exec', 'slate-tech']) {
      const styleOut = buildAllFromFile(sampleBoss, join(workTmp, `style-${styleName}`), 'boss-cn', styleName);
      assert.equal(styleOut.style, styleName);
      const html = readFileSync(styleOut.purePath, 'utf8');
      const res = auditResumeHtml(html, {
        mode: 'boss-cn',
        keywords: 'C#,WinForm,WPF,VisionPro,Halcon,VisionMaster,Modbus,TCP,PLC,九点标定,亚像素,深度学习,OCR',
        minScore: 95,
      });
      assert.equal(res.ats.score, 100, `[${styleName}] ATS ${res.ats.score}: ${JSON.stringify(res.ats.issues)}`);
      assert.equal(res.ats.grade, 'A');
      assert.equal(res.ats.issues.length, 0);
      assert.equal(res.hrAudit.criticalCount, 0);
      assert.equal(res.hrAudit.warningCount, 0);
      if (existsSync(careerOpsAts)) {
        const proc = spawnSync(process.execPath, [careerOpsAts, styleOut.purePath, '--min-score', '95', '--json'], { encoding: 'utf8' });
        assert.equal(proc.status, 0, `[${styleName}] career-ops failed: ${proc.stderr || proc.stdout}`);
        const parsed = JSON.parse(proc.stdout);
        assert.equal(parsed.score, 100, `[${styleName}] career-ops score ${parsed.score}`);
        assert.equal(parsed.grade, 'A');
        assert.equal(parsed.issues.length, 0);
      }
    }
  });

  test('3g. --custom-css injects into pure & editor HTML, and educationPosition/experiencePosition top ordering works', () => {
    const customCssPath = join(workTmp, 'custom-override.css');
    writeFileSync(customCssPath, '/* CUSTOM-MARKER */ .cv-name { letter-spacing: 3px; }', 'utf8');

    const adaptiveData = JSON.parse(readFileSync(sampleBoss, 'utf8'));
    adaptiveData.theme = {
      ...(adaptiveData.theme || {}),
      style: 'canva-blue',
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

  // 4. Mode 2 (bigtech-us) full closed loop
  const sampleBigTech = join(SKILL_ROOT, 'examples', 'sample-resume-bigtech.json');
  const bigTechOutDir = join(workTmp, 'out-bigtech');
  let builtBigTech;

  test('4a. Mode 2 (bigtech-us) generates 3 synced deliverables without photo or self-eval', () => {
    builtBigTech = buildAllFromFile(sampleBigTech, bigTechOutDir, 'bigtech-us');
    assert.equal(builtBigTech.mode, 'bigtech-us');
    const pureHtml = readFileSync(builtBigTech.purePath, 'utf8');
    assert.ok(!pureHtml.includes('一寸证件照'), 'bigtech-us must not render ID photo slot');
    assert.ok(!pureHtml.includes('自我评价'), 'bigtech-us must omit Self-evaluation by default');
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

  test('4d. Mode 2 PDF exports cleanly as EXACTLY 1 A4 page & font-size regex works', () => {
    const editorHtml = readFileSync(builtBigTech.editorPath, 'utf8');
    const scriptMatch = editorHtml.match(/<script>([\s\S]*?)<\/script>/i);
    const coreCssMatch = editorHtml.match(/<style id="cv-core-style">([\s\S]*?)<\/style>/i);
    assert.ok(scriptMatch && coreCssMatch);
    const fontReMatch = scriptMatch[1].match(/coreStyle\.textContent\.replace\(\s*(\/[^/]+\/[a-z]*),\s*'\$1'\s*\+\s*currentFontPt/);
    assert.ok(fontReMatch);
    const fontRe = eval(fontReMatch[1]);
    const mutated = coreCssMatch[1].replace(fontRe, '$18.4pt');
    assert.ok(/html,\s*body\s*\{[\s\S]*?font-size:\s*8\.4pt/i.test(mutated), 'Mode 2 applyFontSize regex failed');

    const outPdf = join(workTmp, 'bigtech-out.pdf');
    const pdfRes = exportPdf(builtBigTech.purePath, outPdf);
    assert.equal(pdfRes.ok, true);
    assert.ok(pdfRes.bytes > 80000);
    assert.equal(pdfRes.pages, 1, `Expected strictly 1 page for bigtech-us, got ${pdfRes.pages}`);
  });

  // 5. Negative RED tests
  test('5a. build-resume.mjs rejects invalid JSON, invalid mode, & invalid style with non-zero exit', () => {
    const badJsonPath = join(workTmp, 'bad.json');
    writeFileSync(badJsonPath, '{"name": ""}', 'utf8');
    const r1 = spawnSync(process.execPath, [join(__dirname, 'build-resume.mjs'), badJsonPath], { encoding: 'utf8' });
    assert.notEqual(r1.status, 0);

    const r2 = spawnSync(process.execPath, [join(__dirname, 'build-resume.mjs'), sampleBoss, '--mode', 'unknown'], { encoding: 'utf8' });
    assert.notEqual(r2.status, 0);

    const r3 = spawnSync(process.execPath, [join(__dirname, 'build-resume.mjs'), sampleBoss, '--style', 'unknown-style'], { encoding: 'utf8' });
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
        <p>期望薪资：15k 工作年限：2年 普通话二乙 一寸证件照替换区 全脱产 培训班 熟悉 OpenClash 和 现场调试，精通一切。</p>
        <p>${'占位文本 '.repeat(60)}</p>
      </body></html>`;
    const badFile = join(workTmp, 'bad-hr.html');
    writeFileSync(badFile, badHrHtml, 'utf8');

    const pBoss = spawnSync(process.execPath, [join(__dirname, 'score-resume.mjs'), badFile, '--mode', 'boss-cn', '--json'], { encoding: 'utf8' });
    assert.equal(pBoss.status, 1);
    const bossIds = new Set(JSON.parse(pBoss.stdout).hrAudit.issues.map(i => i.id));
    for (const id of ['forbidden-header-fields', 'sensitive-terms', 'age-exposed', 'phone-unformatted', 'gmail-domestic-risk', 'cliche-or-lowball', 'low-value-cert', 'bootcamp-phrasing', 'placeholder-photo-slot', 'hardcoded-target-city', 'low-quantification']) {
      assert.ok(bossIds.has(id), `Expected boss-cn HR check to catch ${id}`);
    }

    const pBigTech = spawnSync(process.execPath, [join(__dirname, 'score-resume.mjs'), badFile, '--mode', 'bigtech-us', '--json'], { encoding: 'utf8' });
    assert.equal(pBigTech.status, 1);
    const btIds = new Set(JSON.parse(pBigTech.stdout).hrAudit.issues.map(i => i.id));
    assert.ok(btIds.has('bigtech-photo-warning'));
    assert.ok(btIds.has('bigtech-self-eval-warning'));
    assert.ok(!btIds.has('gmail-domestic-risk'), 'bigtech-us should allow gmail.com');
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
