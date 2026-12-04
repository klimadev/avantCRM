#!/usr/bin/env node
// build-feed.ts — Gera release-feed.json a partir do CHANGELOG.md do web
// Uso: pnpm changelog:build

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const ROOT = resolve(__dirname, '../..');
const WEB_CHANGELOG = resolve(ROOT, 'apps/web/CHANGELOG.md');
const WEB_PKG = resolve(ROOT, 'apps/web/package.json');
const ROOT_CHANGELOG = resolve(ROOT, 'CHANGELOG.md');
const FEED_OUT = resolve(ROOT, 'apps/api/src/generated/release-feed.json');

type ReleaseCategory = 'feature' | 'improvement' | 'fix' | 'security';

interface ReleaseItem {
  category: ReleaseCategory;
  title: string;
  description: string;
}

interface ReleaseEntry {
  version: string;
  releasedAt: string;
  summary: string;
  items: ReleaseItem[];
}

interface ReleaseFeed {
  currentVersion: string;
  releases: ReleaseEntry[];
}

const EDITORIAL_TO_CONTRACT: Record<string, ReleaseCategory> = {
  'Novidade': 'feature',
  'Melhoria': 'improvement',
  'Correção': 'fix',
  'Segurança': 'security',
};

const CONTRACT_TO_EDITORIAL: Record<ReleaseCategory, string> = {
  feature: 'Novidade',
  improvement: 'Melhoria',
  fix: 'Correção',
  security: 'Segurança',
};

function parseChangelog(content: string): ReleaseEntry[] {
  const releases: ReleaseEntry[] = [];
  const lines = content.split('\n');
  let currentRelease: ReleaseEntry | null = null;
  let currentCategory: ReleaseCategory | null = null;
  let inItems = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Match version header: ## [0.1.0] - 2026-12-03
    const versionMatch = trimmed.match(/^##\s*\[(.+?)\]\s*-\s*(\d{4}-\d{2}-\d{2})/);
    if (versionMatch) {
      if (currentRelease) {
        releases.push(currentRelease);
      }
      currentRelease = {
        version: versionMatch[1],
        releasedAt: versionMatch[2],
        summary: '',
        items: [],
      };
      currentCategory = null;
      inItems = false;
      continue;
    }

    if (!currentRelease) continue;

    // Match category header: ### Novidade
    const categoryMatch = trimmed.match(/^###\s*(Novidade|Melhoria|Correção|Segurança)$/);
    if (categoryMatch) {
      const editorial = categoryMatch[1];
      const contract = EDITORIAL_TO_CONTRACT[editorial];
      if (!contract) {
        throw new Error(`Categoria editorial desconhecida: ${editorial} (linha ${i + 1})`);
      }
      currentCategory = contract;
      inItems = true;
      continue;
    }

    if (inItems && currentCategory && trimmed.startsWith('**')) {
      const itemMatch = trimmed.match(/^\*\*(.+?)\*\*\s*[—-]\s*(.+?)\s*:\s*(.+)$/);
      if (!itemMatch) {
        throw new Error(`Formato de item inválido na linha ${i + 1}: ${trimmed}`);
      }
      const [, itemCategory, title, description] = itemMatch;
      const contractCategory = EDITORIAL_TO_CONTRACT[itemCategory.trim()];
      if (!contractCategory) {
        throw new Error(`Categoria de item desconhecida na linha ${i + 1}: ${itemCategory}`);
      }
      if (contractCategory !== currentCategory) {
        throw new Error(`Categoria do item (${itemCategory}) não corresponde à seção atual (${CONTRACT_TO_EDITORIAL[currentCategory]}) na linha ${i + 1}`);
      }
      currentRelease.items.push({
        category: contractCategory,
        title: title.trim(),
        description: description.trim(),
      });
      continue;
    }

    // Empty line ends items section; non-item content is an error
    if (inItems) {
      if (!trimmed) {
        inItems = false;
      } else if (!trimmed.startsWith('**')) {
        throw new Error(`Formato de item inválido na linha ${i + 1}: ${trimmed}`);
      }
    }
  }

  if (currentRelease) {
    releases.push(currentRelease);
  }

  // Generate summary for each release
  for (const release of releases) {
    if (release.items.length > 0) {
      const first = release.items[0];
      release.summary = `${CONTRACT_TO_EDITORIAL[first.category]}: ${first.title}`;
    } else {
      release.summary = `Release ${release.version}`;
    }
  }

  // Sort by semver desc
  releases.sort((a, b) => compareSemver(b.version, a.version));
  return releases;
}

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na !== nb) return na - nb;
  }
  return 0;
}

function getCurrentVersion(): string {
  if (!existsSync(WEB_PKG)) {
    throw new Error(`package.json não encontrado em ${WEB_PKG}`);
  }
  const pkg = JSON.parse(readFileSync(WEB_PKG, 'utf-8'));
  return pkg.version;
}

function generateRootChangelog(releases: ReleaseEntry[]): string {
  const lines = [
    '# Changelog',
    '',
    'Todas as mudanças notáveis neste projeto serão documentadas neste arquivo.',
    '',
    'O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),',
    'e este projeto adere a [Versionamento Semântico](https://semver.org/lang/pt-BR/).',
    '',
  ];

  for (const release of releases) {
    lines.push(`## [${release.version}] - ${release.releasedAt}`);
    lines.push('');

    const byCategory: Record<ReleaseCategory, ReleaseItem[]> = {
      feature: [],
      improvement: [],
      fix: [],
      security: [],
    };

    for (const item of release.items) {
      byCategory[item.category].push(item);
    }

    const categoryOrder: ReleaseCategory[] = ['feature', 'improvement', 'fix', 'security'];
    for (const cat of categoryOrder) {
      const items = byCategory[cat];
      if (items.length === 0) continue;
      lines.push(`### ${CONTRACT_TO_EDITORIAL[cat]}`);
      lines.push('');
      for (const item of items) {
        lines.push(`**${CONTRACT_TO_EDITORIAL[cat]}** — ${item.title}: ${item.description}`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

function main() {
  if (!existsSync(WEB_CHANGELOG)) {
    console.error(`CHANGELOG.md não encontrado em ${WEB_CHANGELOG}`);
    process.exit(1);
  }

  const changelogContent = readFileSync(WEB_CHANGELOG, 'utf-8');
  const releases = parseChangelog(changelogContent);
  const currentVersion = getCurrentVersion();

  // Verify currentVersion exists in releases
  const hasCurrent = releases.some(r => r.version === currentVersion);
  if (!hasCurrent && releases.length > 0) {
    console.warn(`Aviso: currentVersion ${currentVersion} não encontrada no CHANGELOG`);
  }

  const feed: ReleaseFeed = { currentVersion, releases };

  // Write release feed
  writeFileSync(FEED_OUT, JSON.stringify(feed, null, 2) + '\n');
  console.log(`Feed gerado: ${FEED_OUT}`);

  // Write root CHANGELOG.md
  const rootChangelog = generateRootChangelog(releases);
  writeFileSync(ROOT_CHANGELOG, rootChangelog);
  console.log(`Root CHANGELOG.md gerado: ${ROOT_CHANGELOG}`);

  console.log('✓ changelog:build concluído com sucesso');
}

main();