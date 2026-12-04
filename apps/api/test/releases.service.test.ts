import {
  NotFoundException,
} from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { seedDatabase } from '../src/database/seed.js';
import { ReleasesService } from '../src/releases/releases.service.js';

describe('ReleasesService', () => {
  let db: AppDatabase;
  let service: ReleasesService;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new ReleasesService(db);
  });

  afterEach(() => {
    db.$client.close();
  });

  it('retorna feed com releases, readAt por usuário e unreadCount', async () => {
    const feed = service.getFeed('tenant-avant', 'm-carla');
    
    expect(feed.currentVersion).toBeDefined();
    expect(feed.releases).toBeInstanceOf(Array);
    expect(feed.releases.length).toBeGreaterThan(0);
    expect(feed.unreadCount).toBe(feed.releases.length); // all unread initially
    feed.releases.forEach((release: { version: string; releasedAt: string; summary: string; items: Array<{ category: string; title: string; description: string }>; readAt: string | null }) => {
      expect(release.version).toBeDefined();
      expect(release.releasedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(release.summary).toBeDefined();
      expect(release.items).toBeInstanceOf(Array);
      expect(release.readAt).toBeNull();
      release.items.forEach((item: { category: string; title: string; description: string }) => {
        expect(['feature', 'improvement', 'fix', 'security']).toContain(item.category);
        expect(item.title).toBeDefined();
        expect(item.description).toBeDefined();
      });
    });
  });

  it('marca release como lida idempotentemente preservando primeira leitura', async () => {

    const version = '0.1.0';
    
    const firstRead = service.markRead('tenant-avant', 'm-carla', version);
    expect(firstRead.version).toBe(version);
    expect(firstRead.readAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    
    const secondRead = service.markRead('tenant-avant', 'm-carla', version);
    expect(secondRead.version).toBe(version);
    expect(secondRead.readAt).toBe(firstRead.readAt); // same timestamp preserved
  });

  it('rejeita versão inexistente com NotFoundException', () => {
    expect(() => service.markRead('tenant-avant', 'm-carla', '999.999.999'))
      .toThrow(NotFoundException);
  });

  it('isola leituras entre usuários do mesmo tenant', () => {
    const version = '0.1.0';
    
    service.markRead('tenant-avant', 'm-carla', version);
    
    const feedCarla = service.getFeed('tenant-avant', 'm-carla');
    const feedRafael = service.getFeed('tenant-avant', 'm-rafael');
    
    const carlaRelease = feedCarla.releases.find((r: { version: string; readAt: string | null }) => r.version === version);
    const rafaelRelease = feedRafael.releases.find((r: { version: string; readAt: string | null }) => r.version === version);
    
    expect(carlaRelease?.readAt).not.toBeNull();
    expect(rafaelRelease?.readAt).toBeNull();
    expect(feedCarla.unreadCount).toBe(feedRafael.unreadCount - 1);
  });

  it('isola leituras entre tenants', () => {
    const version = '0.1.0';
    
    service.markRead('tenant-avant', 'm-carla', version);
    
    const feedAvant = service.getFeed('tenant-avant', 'm-carla');
    const feedBeta = service.getFeed('tenant-beta', 'beta-beatriz');
    
    const avantRelease = feedAvant.releases.find((r: { version: string; readAt: string | null }) => r.version === version);
    const betaRelease = feedBeta.releases.find((r: { version: string; readAt: string | null }) => r.version === version);
    
    expect(avantRelease?.readAt).not.toBeNull();
    expect(betaRelease?.readAt).toBeNull();
  });

  it('retorna meta com APP_VERSION e COMMIT_SHA quando definidos', async () => {
    process.env.APP_VERSION = '1.2.3';
    process.env.COMMIT_SHA = 'abc123';
    
    try {
      const meta = service.getMeta();
      expect(meta.version).toBe('1.2.3');
      expect(meta.commitSha).toBe('abc123');
    } finally {
      delete process.env.APP_VERSION;
      delete process.env.COMMIT_SHA;
    }
  });

  it('usa feed como fallback de versão quando APP_VERSION não definido', async () => {
    delete process.env.APP_VERSION;
    delete process.env.COMMIT_SHA;
    
    const meta = service.getMeta();
    const feed = service.getFeed('tenant-avant', 'm-carla');
    
    expect(meta.version).toBe(feed.currentVersion);
    expect(meta.commitSha).toBeNull();
  });
});