import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ReleaseDto, ReleaseFeedDto, ReleaseItemDto, ReleaseReadDto } from '@avantcrm/contracts';
import { eq, and, inArray } from 'drizzle-orm';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { releaseReads } from '../database/schema.js';
import * as fs from 'node:fs';

type ReleaseFeedData = {
  currentVersion: string;
  releases: Array<{
    version: string;
    releasedAt: string;
    summary: string;
    items: Array<{ category: string; title: string; description: string }>;
  }>;
};

function loadReleaseFeed(): ReleaseFeedData {
  const content = fs.readFileSync(new URL('../generated/release-feed.json', import.meta.url), 'utf-8');
  return JSON.parse(content) as ReleaseFeedData;
}

@Injectable()
export class ReleasesService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  private getRawFeed(): ReleaseFeedData {
    return loadReleaseFeed();
  }

  private mapReleaseItem = (item: { category: string; title: string; description: string }): ReleaseItemDto => {
    return {
      category: item.category as ReleaseItemDto['category'],
      title: item.title,
      description: item.description,
    };
  };

  getFeed(tenantId: string, userId: string): ReleaseFeedDto {
    const feed = this.getRawFeed();
    const versions = feed.releases.map((r) => r.version);

    // Get user's read versions
    const readRows = this.db
      .select({ version: releaseReads.version, readAt: releaseReads.readAt })
      .from(releaseReads)
      .where(and(eq(releaseReads.tenantId, tenantId), eq(releaseReads.userId, userId), inArray(releaseReads.version, versions)))
      .all();

    const readMap = new Map(readRows.map((r) => [r.version, r.readAt]));

    const releases: ReleaseDto[] = feed.releases.map((r) => ({
      version: r.version,
      releasedAt: r.releasedAt,
      summary: r.summary,
      items: r.items.map(this.mapReleaseItem),
      readAt: readMap.get(r.version) ?? null,
    }));

    const unreadCount = releases.filter((r) => r.readAt === null).length;

    return {
      currentVersion: feed.currentVersion,
      unreadCount,
      releases,
    };
  }

  markRead(tenantId: string, userId: string, version: string): ReleaseReadDto {
    const feed = this.getRawFeed();
    const releaseExists = feed.releases.some((r) => r.version === version);
    if (!releaseExists) {
      throw new NotFoundException(`Release ${version} not found`);
    }

    const existing = this.db
      .select({ readAt: releaseReads.readAt })
      .from(releaseReads)
      .where(and(eq(releaseReads.tenantId, tenantId), eq(releaseReads.userId, userId), eq(releaseReads.version, version)))
      .get();

    const readAt = new Date().toISOString();

    if (existing) {
      // Idempotent: preserve first read
      return { version, readAt: existing.readAt };
    }

    this.db.insert(releaseReads).values({
      tenantId,
      userId,
      version,
      readAt,
    }).run();

    return { version, readAt };
  }

  getMeta(): { version: string; commitSha: string | null } {
    const feed = this.getRawFeed();
    const version = process.env.APP_VERSION ?? feed.currentVersion;
    const commitSha = process.env.COMMIT_SHA ?? null;
    return { version, commitSha };
  }
}