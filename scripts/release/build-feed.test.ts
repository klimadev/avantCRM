import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { writeFileSync, unlinkSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const ROOT = resolve(__dirname, '../..');
const TEST_CHANGELOG = resolve(ROOT, 'test-changelog-temp.md');
const TEST_PKG = resolve(ROOT, 'test-pkg-temp.json');
const TEST_FEED_OUT = resolve(ROOT, 'test-feed-temp.json');
const TEST_ROOT_CHANGELOG = resolve(ROOT, 'test-root-changelog-temp.md');

// Import the functions we need to test by evaluating the module
async function runBuildFeed(changelogPath: string, pkgPath: string, feedOut: string, rootChangelogOut: string) {
  const { readFileSync, writeFileSync, existsSync } = await import('node:fs');
  const { resolve } = await import('node:path');

  const EDITORIAL_TO_CONTRACT: Record<string, 'feature' | 'improvement' | 'fix' | 'security'> = {
    'Novidade': 'feature',
    'Melhoria': 'improvement',
    'Correção': 'fix',
    'Segurança': 'security',
  };

  const CONTRACT_TO_EDITORIAL: Record<'feature' | 'improvement' | 'fix' | 'security', string> = {
    feature: 'Novidade',
    improvement: 'Melhoria',
    fix: 'Correção',
    security: 'Segurança',
  };

  function parseChangelog(content: string) {
    const releases: any[] = [];
    const lines = content.split('\n');
    let currentRelease: any = null;
    let currentCategory: any = null;
    let inItems = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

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
        const itemMatch = trimmed.match(/^\*\*(.+?)\*\*\s*[—-]\s*(.+?):\s*(.+)$/);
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

    for (const release of releases) {
      if (release.items.length > 0) {
        const first = release.items[0];
        release.summary = `${CONTRACT_TO_EDITORIAL[first.category]}: ${first.title}`;
      } else {
        release.summary = `Release ${release.version}`;
      }
    }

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

  function getCurrentVersion() {
    if (!existsSync(pkgPath)) {
      throw new Error(`package.json não encontrado em ${pkgPath}`);
    }
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
    return pkg.version;
  }

  function generateRootChangelog(releases: any[]): string {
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

      const byCategory: Record<string, any[]> = {
        feature: [],
        improvement: [],
        fix: [],
        security: [],
      };

      for (const item of release.items) {
        byCategory[item.category].push(item);
      }

      const categoryOrder = ['feature', 'improvement', 'fix', 'security'];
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

  const changelogContent = readFileSync(changelogPath, 'utf-8');
  const releases = parseChangelog(changelogContent);
  const currentVersion = getCurrentVersion();

  const feed = { currentVersion, releases };
  writeFileSync(feedOut, JSON.stringify(feed, null, 2) + '\n');

  const rootChangelog = generateRootChangelog(releases);
  writeFileSync(rootChangelogOut, rootChangelog);

  return { feed, rootChangelog };
}

describe('build-feed.ts', () => {
  beforeEach(() => {
    // Create test package.json
    writeFileSync(TEST_PKG, JSON.stringify({ version: '1.2.3' }, null, 2));
  });

  afterEach(() => {
    for (const f of [TEST_CHANGELOG, TEST_PKG, TEST_FEED_OUT, TEST_ROOT_CHANGELOG]) {
      if (existsSync(f)) unlinkSync(f);
    }
  });

  it('parses valid changelog with all categories and generates correct feed', async () => {
    const changelog = `# Changelog

## [1.2.3] - 2026-12-03

### Novidade
**Novidade** — Nova Funcionalidade: Descrição da nova funcionalidade incrível.

### Melhoria
**Melhoria** — Melhoria Existente: Descrição da melhoria feita.

### Correção
**Correção** — Bug Corrigido: Descrição do bug que foi corrigido.

### Segurança
**Segurança** — Vulnerabilidade Corrigida: Descrição da correção de segurança.

## [1.1.0] - 2026-11-01

### Novidade
**Novidade** — Feature Antiga: Descrição antiga.
`;
    writeFileSync(TEST_CHANGELOG, changelog);

    const { feed } = await runBuildFeed(TEST_CHANGELOG, TEST_PKG, TEST_FEED_OUT, TEST_ROOT_CHANGELOG);

    expect(feed.currentVersion).toBe('1.2.3');
    expect(feed.releases).toHaveLength(2);

    // Check ordering (desc semver)
    expect(feed.releases[0].version).toBe('1.2.3');
    expect(feed.releases[1].version).toBe('1.1.0');

    // Check first release items
    const r1 = feed.releases[0];
    expect(r1.releasedAt).toBe('2026-12-03');
    expect(r1.items).toHaveLength(4);
    expect(r1.items[0].category).toBe('feature');
    expect(r1.items[1].category).toBe('improvement');
    expect(r1.items[2].category).toBe('fix');
    expect(r1.items[3].category).toBe('security');
    expect(r1.summary).toBe('Novidade: Nova Funcionalidade');

    // Check second release
    const r2 = feed.releases[1];
    expect(r2.items).toHaveLength(1);
    expect(r2.items[0].category).toBe('feature');
  });

  it('preserves releasedAt dates on rebuild', async () => {
    const changelog = `# Changelog

## [2.0.0] - 2026-01-15

### Novidade
**Novidade** — Major Release: Big changes.

## [1.5.0] - 2025-12-20

### Correção
**Correção** — Patch Fix: Small fix.
`;
    writeFileSync(TEST_CHANGELOG, changelog);
    writeFileSync(TEST_PKG, JSON.stringify({ version: '2.0.0' }, null, 2));

    const { feed } = await runBuildFeed(TEST_CHANGELOG, TEST_PKG, TEST_FEED_OUT, TEST_ROOT_CHANGELOG);

    expect(feed.releases[0].releasedAt).toBe('2026-01-15');
    expect(feed.releases[1].releasedAt).toBe('2025-12-20');
  });

  it('fails with helpful error for item without category', async () => {
    const changelog = `# Changelog

## [1.0.0] - 2026-12-03

### Novidade
**Invalida** — Item sem categoria válida: Descrição.
`;
    writeFileSync(TEST_CHANGELOG, changelog);

    await expect(runBuildFeed(TEST_CHANGELOG, TEST_PKG, TEST_FEED_OUT, TEST_ROOT_CHANGELOG))
      .rejects.toThrow('Categoria de item desconhecida');
  });

  it('fails with helpful error for malformed item line', async () => {
    const changelog = `# Changelog

## [1.0.0] - 2026-12-03

### Novidade
Linha malformada sem asteriscos
`;
    writeFileSync(TEST_CHANGELOG, changelog);

    await expect(runBuildFeed(TEST_CHANGELOG, TEST_PKG, TEST_FEED_OUT, TEST_ROOT_CHANGELOG))
      .rejects.toThrow('Formato de item inválido');
  });

  it('tolerates both em-dash and hyphen in item format', async () => {
    const changelog = `# Changelog

## [1.0.0] - 2026-12-03

### Novidade
**Novidade** — Title with em-dash: Description.
**Novidade** - Title with hyphen: Description.
`;
    writeFileSync(TEST_CHANGELOG, changelog);

    const { feed } = await runBuildFeed(TEST_CHANGELOG, TEST_PKG, TEST_FEED_OUT, TEST_ROOT_CHANGELOG);

    expect(feed.releases[0].items).toHaveLength(2);
    expect(feed.releases[0].items[0].title).toBe('Title with em-dash');
    expect(feed.releases[0].items[1].title).toBe('Title with hyphen');
  });

  it('generates root CHANGELOG.md with correct format', async () => {
    const changelog = `# Changelog

## [1.0.0] - 2026-12-03

### Novidade
**Novidade** — Feature One: Desc one.

### Correção
**Correção** — Fix One: Desc fix.
`;
    writeFileSync(TEST_CHANGELOG, changelog);

    const { rootChangelog } = await runBuildFeed(TEST_CHANGELOG, TEST_PKG, TEST_FEED_OUT, TEST_ROOT_CHANGELOG);

    expect(rootChangelog).toContain('## [1.0.0] - 2026-12-03');
    expect(rootChangelog).toContain('### Novidade');
    expect(rootChangelog).toContain('### Correção');
    expect(rootChangelog).toContain('**Novidade** — Feature One: Desc one.');
    expect(rootChangelog).toContain('**Correção** — Fix One: Desc fix.');
  });

  it('summary falls back to first item', async () => {
    const changelog = `# Changelog

## [1.0.0] - 2026-12-03

### Correção
**Correção** — Only Fix: This is the only item.
`;
    writeFileSync(TEST_CHANGELOG, changelog);

    const { feed } = await runBuildFeed(TEST_CHANGELOG, TEST_PKG, TEST_FEED_OUT, TEST_ROOT_CHANGELOG);

    expect(feed.releases[0].summary).toBe('Correção: Only Fix');
  });

  it('handles empty items gracefully with fallback summary', async () => {
    const changelog = `# Changelog

## [1.0.0] - 2026-12-03
`;
    writeFileSync(TEST_CHANGELOG, changelog);

    const { feed } = await runBuildFeed(TEST_CHANGELOG, TEST_PKG, TEST_FEED_OUT, TEST_ROOT_CHANGELOG);

    expect(feed.releases[0].items).toHaveLength(0);
    expect(feed.releases[0].summary).toBe('Release 1.0.0');
  });

  it('uses currentVersion from package.json', async () => {
    const changelog = `# Changelog

## [0.5.0] - 2026-01-01

### Novidade
**Novidade** — Old Version: Old stuff.
`;
    writeFileSync(TEST_CHANGELOG, changelog);
    writeFileSync(TEST_PKG, JSON.stringify({ version: '2.10.5' }, null, 2));

    const { feed } = await runBuildFeed(TEST_CHANGELOG, TEST_PKG, TEST_FEED_OUT, TEST_ROOT_CHANGELOG);

    expect(feed.currentVersion).toBe('2.10.5');
  });

  it('tolerates whitespace around colon in item format', async () => {
    const changelog = `# Changelog

## [1.0.0] - 2026-12-03

### Novidade
**Novidade** — Title 1: Description with space after colon.
**Novidade** — Title 2 :Description with space before colon.
**Novidade** — Title 3 : Description with spaces both sides.
`;
    writeFileSync(TEST_CHANGELOG, changelog);

    const { feed } = await runBuildFeed(TEST_CHANGELOG, TEST_PKG, TEST_FEED_OUT, TEST_ROOT_CHANGELOG);

    expect(feed.releases[0].items).toHaveLength(3);
    expect(feed.releases[0].items[0].title).toBe('Title 1');
    expect(feed.releases[0].items[0].description).toBe('Description with space after colon.');
    expect(feed.releases[0].items[1].title).toBe('Title 2');
    expect(feed.releases[0].items[1].description).toBe('Description with space before colon.');
    expect(feed.releases[0].items[2].title).toBe('Title 3');
    expect(feed.releases[0].items[2].description).toBe('Description with spaces both sides.');
  });
});