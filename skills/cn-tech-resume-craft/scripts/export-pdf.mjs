#!/usr/bin/env node

/**
 * export-pdf.mjs — Export HTML resume to A4 PDF using local Chrome or Edge headless.
 *
 * Uses a temporary --user-data-dir so it works reliably even when the user's daily
 * Chrome browser is already running, then cleans up the temp directory cleanly.
 *
 * Usage:
 *   node export-pdf.mjs <input.html> <output.pdf> [--browser <path>]
 *   node export-pdf.mjs --help
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function findBrowser(explicitPath) {
  if (explicitPath) {
    if (existsSync(explicitPath)) return explicitPath;
    throw new Error(`Specified browser not found: ${explicitPath}`);
  }
  const candidates = [];
  if (process.platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env.LOCALAPPDATA || '';
    candidates.push(
      join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    );
  } else {
    candidates.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge');
  }
  for (const c of candidates) {
    if (c && existsSync(c)) return c;
  }
  throw new Error('Could not find Chrome or Edge executable. Pass --browser <path>.');
}

export function exportPdf(inputHtml, outputPdf, browserPath = null) {
  const absHtml = resolve(inputHtml);
  const absPdf = resolve(outputPdf);
  if (!existsSync(absHtml)) {
    throw new Error(`Input HTML not found: ${absHtml}`);
  }
  mkdirSync(dirname(absPdf), { recursive: true });
  const browser = findBrowser(browserPath);
  const tmpProfile = mkdtempSync(join(tmpdir(), 'cn-resume-pdf-'));

  try {
    const fileUrl = pathToFileURL(absHtml).href;
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--no-pdf-header-footer',
      `--user-data-dir=${tmpProfile}`,
      `--print-to-pdf=${absPdf}`,
      fileUrl,
    ];
    const res = spawnSync(browser, args, { encoding: 'utf8', timeout: 30000 });
    if (res.error) throw res.error;
    if (!existsSync(absPdf)) {
      throw new Error(`Browser exited with ${res.status} without creating PDF. ${res.stderr || ''}`);
    }
    const buf = readFileSync(absPdf);
    if (!buf.subarray(0, 5).toString('latin1').startsWith('%PDF-')) {
      throw new Error('Generated file does not have a valid %PDF- header.');
    }
    const pageMatches = buf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g);
    const pages = pageMatches ? pageMatches.length : 0;
    const bytes = statSync(absPdf).size;
    return { ok: true, pdfPath: absPdf, bytes, pages, browser };
  } finally {
    rmSync(tmpProfile, { recursive: true, force: true });
  }
}

function main() {
  const args = process.argv.slice(2);
  if (args.length < 2 || args.includes('-h') || args.includes('--help')) {
    console.log('Usage: node export-pdf.mjs <input.html> <output.pdf> [--browser <path>]');
    process.exit(0);
  }
  let browser = null;
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--browser' && args[i + 1]) browser = args[++i];
    else if (!args[i].startsWith('-')) positional.push(args[i]);
  }
  if (positional.length < 2) {
    console.error('Error: require <input.html> and <output.pdf>.');
    process.exit(1);
  }
  const result = exportPdf(positional[0], positional[1], browser);
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
