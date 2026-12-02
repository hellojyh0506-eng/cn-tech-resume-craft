#!/usr/bin/env node

/**
 * release.mjs — Maintainer version-bump, verification gate, & local sync helper.
 *
 * Usage:
 *   node scripts/release.mjs --bump <x.y.z> [--sync] [--dry-run]
 *   node scripts/release.mjs --help
 */

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const SKILL_DIR = join(REPO_ROOT, 'skills', 'cn-tech-resume-craft');

const VERSION_FILES = {
  manifest: join(SKILL_DIR, 'version.json'),
  plugin: join(REPO_ROOT, '.claude-plugin', 'plugin.json'),
  marketplace: join(REPO_ROOT, '.claude-plugin', 'marketplace.json'),
};

function showHelp() {
  console.log(`Usage: node scripts/release.mjs --bump <x.y.z> [--sync] [--dry-run]

Options:
  --bump <x.y.z>   Target SemVer release version (e.g. 1.3.0)
  --sync           Copy skills/cn-tech-resume-craft to ~/.gemini/config/skills and ~/.agents/skills
  --dry-run        Validate inputs and preview changes without writing files
  -h, --help       Show this help message
`);
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    showHelp();
    process.exit(0);
  }

  let nextVersion = null;
  const doSync = args.includes('--sync');
  const dryRun = args.includes('--dry-run');

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--bump' && args[i + 1]) {
      nextVersion = args[++i].replace(/^v/i, '');
    }
  }

  if (!nextVersion || !/^\d+\.\d+\.\d+$/.test(nextVersion)) {
    console.error('Error: --bump <x.y.z> requires a valid 3-part SemVer string (e.g. 1.3.0).');
    process.exit(1);
  }

  const today = new Date().toISOString().slice(0, 10);
  const manifest = JSON.parse(readFileSync(VERSION_FILES.manifest, 'utf8'));
  const plugin = JSON.parse(readFileSync(VERSION_FILES.plugin, 'utf8'));
  const marketplace = JSON.parse(readFileSync(VERSION_FILES.marketplace, 'utf8'));

  if (dryRun) {
    console.log(`[dry-run] Would bump ${manifest.version} -> ${nextVersion} (${today}) across:`);
    for (const p of Object.values(VERSION_FILES)) console.log(`  - ${p}`);
    if (doSync) console.log('  - Would run E2E suite & sync to ~/.gemini/config/skills & ~/.agents/skills');
    process.exit(0);
  }

  manifest.version = nextVersion;
  manifest.updatedAt = today;
  plugin.version = nextVersion;
  if (marketplace.metadata) marketplace.metadata.version = nextVersion;
  if (Array.isArray(marketplace.plugins) && marketplace.plugins[0]) {
    marketplace.plugins[0].version = nextVersion;
  }

  writeFileSync(VERSION_FILES.manifest, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  writeFileSync(VERSION_FILES.plugin, `${JSON.stringify(plugin, null, 2)}\n`, 'utf8');
  writeFileSync(VERSION_FILES.marketplace, `${JSON.stringify(marketplace, null, 2)}\n`, 'utf8');

  console.log(`Updated version metadata to v${nextVersion}. Running E2E verification gate...`);
  const testProc = spawnSync(process.execPath, [join(SKILL_DIR, 'scripts', 'test-e2e.mjs')], {
    stdio: 'inherit',
  });
  if (testProc.status !== 0) {
    console.error('Release aborted: E2E verification failed.');
    process.exit(1);
  }

  if (doSync) {
    const home = homedir();
    for (const dest of [
      join(home, '.gemini', 'config', 'skills', 'cn-tech-resume-craft'),
      join(home, '.agents', 'skills', 'cn-tech-resume-craft'),
    ]) {
      cpSync(SKILL_DIR, dest, { recursive: true, force: true });
      console.log(`Synced skill to ${dest}`);
    }
  }

  console.log(`
Next steps to publish v${nextVersion}:
  1. Update CHANGELOG.md with v${nextVersion} notes
  2. git add -A && git commit -m "chore(release): v${nextVersion}"
  3. git tag -a v${nextVersion} -m "Release v${nextVersion}"
  4. git push origin main --tags
  5. gh release create v${nextVersion} --repo ${manifest.repo} --title "v${nextVersion}" --notes-file CHANGELOG.md
`);
}

main();
