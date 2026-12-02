#!/usr/bin/env node

/**
 * update-skill.mjs — Zero-dependency version checker & self-updater for cn-tech-resume-craft.
 *
 * Usage:
 *   node update-skill.mjs --version
 *   node update-skill.mjs --check [--json]
 *   node update-skill.mjs --apply [--sync-all] [--dry-run] [--json]
 *   node update-skill.mjs --help
 */

import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SKILL_ROOT = resolve(__dirname, '..');
const MANIFEST_PATH = join(SKILL_ROOT, 'version.json');

export function readLocalManifest(manifestPath = MANIFEST_PATH) {
  if (!existsSync(manifestPath)) {
    throw new Error(`Missing version manifest: ${manifestPath}`);
  }
  return JSON.parse(readFileSync(manifestPath, 'utf8'));
}

export function compareSemver(a, b) {
  const parse = (v) => String(v || '0.0.0')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da < db) return -1;
    if (da > db) return 1;
  }
  return 0;
}

async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'cn-tech-resume-craft-updater',
        'Accept': 'application/json',
      },
      signal: ctrl.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function checkForUpdate(manifest = readLocalManifest()) {
  let remoteVersion = null;
  let source = null;
  let remoteUpdatedAt = null;
  const errors = [];

  if (manifest.manifestUrl) {
    try {
      const remoteManifest = await fetchJsonWithTimeout(manifest.manifestUrl, 8000);
      if (remoteManifest?.version) {
        remoteVersion = String(remoteManifest.version).replace(/^v/i, '');
        remoteUpdatedAt = remoteManifest.updatedAt || null;
        source = 'manifestUrl';
      }
    } catch (err) {
      errors.push(`manifestUrl: ${err.message}`);
    }
  }

  if (!remoteVersion && manifest.releasesApiUrl) {
    try {
      const rel = await fetchJsonWithTimeout(manifest.releasesApiUrl, 8000);
      if (rel?.tag_name) {
        remoteVersion = String(rel.tag_name).replace(/^v/i, '');
        remoteUpdatedAt = rel.published_at || null;
        source = 'releasesApiUrl';
      }
    } catch (err) {
      errors.push(`releasesApiUrl: ${err.message}`);
    }
  }

  if (!remoteVersion) {
    throw new Error(`Failed to fetch remote version (${errors.join('; ')})`);
  }

  const updateAvailable = compareSemver(manifest.version, remoteVersion) < 0;
  return {
    ok: true,
    name: manifest.name,
    localVersion: manifest.version,
    remoteVersion,
    remoteUpdatedAt,
    updateAvailable,
    changelogUrl: manifest.changelogUrl || `https://github.com/${manifest.repo}/blob/${manifest.branch || 'main'}/CHANGELOG.md`,
    source,
  };
}

function collectInstallTargets(syncAll) {
  const targets = new Set([SKILL_ROOT]);
  if (syncAll) {
    const home = homedir();
    const geminiTarget = join(home, '.gemini', 'config', 'skills', 'cn-tech-resume-craft');
    const agentsTarget = join(home, '.agents', 'skills', 'cn-tech-resume-craft');
    if (existsSync(geminiTarget)) targets.add(geminiTarget);
    if (existsSync(agentsTarget)) targets.add(agentsTarget);
  }
  return [...targets];
}

export function applyUpdate({ syncAll = false, dryRun = false } = {}) {
  const manifest = readLocalManifest();
  const repo = manifest.repo || 'hellojyh0506-eng/cn-tech-resume-craft';
  const branch = manifest.branch || 'main';
  const repoUrl = `https://github.com/${repo}.git`;
  const targets = collectInstallTargets(syncAll);

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      repoUrl,
      branch,
      localVersion: manifest.version,
      targets,
    };
  }

  const stageDir = mkdtempSync(join(tmpdir(), 'cn-resume-update-'));
  const cloneDir = join(stageDir, 'repo');
  const backups = [];

  try {
    const clone = spawnSync('git', ['clone', '--depth', '1', '--branch', branch, repoUrl, cloneDir], {
      encoding: 'utf8',
    });
    if (clone.status !== 0) {
      throw new Error(`git clone failed: ${clone.stderr || clone.stdout}`);
    }

    const fetchedSkillDir = join(cloneDir, 'skills', 'cn-tech-resume-craft');
    const fetchedSkillMd = join(fetchedSkillDir, 'SKILL.md');
    const fetchedVersionPath = join(fetchedSkillDir, 'version.json');
    if (!existsSync(fetchedSkillMd) || !existsSync(fetchedVersionPath)) {
      throw new Error('Downloaded repository is missing skills/cn-tech-resume-craft/SKILL.md or version.json');
    }

    const remoteManifest = JSON.parse(readFileSync(fetchedVersionPath, 'utf8'));

    for (const target of targets) {
      const backupDir = join(stageDir, `backup_${backups.length}`);
      if (existsSync(target)) {
        cpSync(target, backupDir, { recursive: true, force: true });
        backups.push({ target, backupDir });
      }
      mkdirSync(target, { recursive: true });
      cpSync(fetchedSkillDir, target, { recursive: true, force: true });
    }

    return {
      ok: true,
      dryRun: false,
      updatedFrom: manifest.version,
      updatedTo: remoteManifest.version || 'unknown',
      targets,
    };
  } catch (err) {
    for (const b of backups) {
      try {
        cpSync(b.backupDir, b.target, { recursive: true, force: true });
      } catch {
        // best-effort rollback
      }
    }
    throw err;
  } finally {
    rmSync(stageDir, { recursive: true, force: true });
  }
}

function showHelp() {
  console.log(`Usage: node update-skill.mjs [options]

Options:
  -v, --version   Print current skill version
  --check         Check GitHub for a newer release (default)
  --apply         Download & update local installed skill files from GitHub
  --sync-all      With --apply, also update ~/.gemini/config/skills & ~/.agents/skills if present
  --dry-run       With --apply, preview target paths without modifying files
  --json          Output machine-readable JSON
  -h, --help      Show this help message
`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    showHelp();
    process.exit(0);
  }

  const asJson = args.includes('--json');
  if (args.includes('-v') || args.includes('--version')) {
    const manifest = readLocalManifest();
    if (asJson) {
      console.log(JSON.stringify({ name: manifest.name, version: manifest.version }));
    } else {
      console.log(`${manifest.name} v${manifest.version}`);
    }
    process.exit(0);
  }

  if (args.includes('--apply')) {
    const res = applyUpdate({
      syncAll: args.includes('--sync-all'),
      dryRun: args.includes('--dry-run'),
    });
    if (asJson) {
      console.log(JSON.stringify(res, null, 2));
    } else if (res.dryRun) {
      console.log(`[dry-run] Would update from ${res.repoUrl} (${res.branch}) into:\n- ${res.targets.join('\n- ')}`);
    } else {
      console.log(`Updated ${res.updatedFrom} -> ${res.updatedTo} across ${res.targets.length} target(s):\n- ${res.targets.join('\n- ')}`);
    }
    process.exit(0);
  }

  const res = await checkForUpdate();
  if (asJson) {
    console.log(JSON.stringify(res, null, 2));
  } else if (res.updateAvailable) {
    console.log(`Update available for ${res.name}: v${res.localVersion} -> v${res.remoteVersion} (${res.changelogUrl})`);
    console.log('Run: node scripts/update-skill.mjs --apply --sync-all');
  } else {
    console.log(`${res.name} is up to date (v${res.localVersion}, checked via ${res.source}).`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}
