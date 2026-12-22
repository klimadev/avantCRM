import { readFileSync } from 'node:fs';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { count, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { migrateDatabase, type AppDatabase } from '../src/database/database.js';
import { channelConnections, schema } from '../src/database/schema.js';

describe('channel_connections legacy migration', () => {
  it('preserves legacy rows, assigns a valid owner and allows null API keys', () => {
    const sqlite = new Database(':memory:');
    const baseline = readFileSync(
      new URL('../src/database/migrations/0000_blue_wither.sql', import.meta.url),
      'utf8',
    ).replaceAll('--> statement-breakpoint', '');
    sqlite.exec(baseline);
    sqlite.exec(`
      INSERT INTO tenants (id, name, created_at) VALUES ('tenant-1', 'Tenant', '2025-01-01T00:00:00.000Z');
      INSERT INTO teams (id, tenant_id, name) VALUES ('team-1', 'tenant-1', 'Equipe');
      INSERT INTO roles (id, tenant_id, name, level, data_scope, permissions)
        VALUES ('role-owner', 'tenant-1', 'Dono', 4, 'ALL', '[]');
      INSERT INTO users (id, tenant_id, team_id, role_id, email, name, initials, color, password_hash)
        VALUES ('user-owner', 'tenant-1', 'team-1', 'role-owner', 'owner@test.com', 'Owner', 'OW', '#000000', 'hash');
      INSERT INTO channel_connections (id, tenant_id, name, instance, base_url, api_key_encrypted, status, created_at)
        VALUES ('conn-legacy', 'tenant-1', 'Legada', 'legacy', 'https://baileygate.test', 'encrypted', 'error', '2025-01-01T00:00:00.000Z');
    `);

    const db = drizzle(sqlite, { schema }) as AppDatabase;
    try {
      migrateDatabase(db);

      const legacy = db.select().from(channelConnections).where(eq(channelConnections.id, 'conn-legacy')).get();
      expect(legacy).toMatchObject({
        tenantId: 'tenant-1',
        ownerId: 'user-owner',
        name: 'Legada',
        instance: 'legacy',
        apiKeyEncrypted: 'encrypted',
        phone: null,
        color: '#2563EB',
        status: 'error',
        deletedAt: null,
        provider: 'baileygate',
      });
      expect(sqlite.pragma('user_version', { simple: true })).toBe(11);

      db.insert(channelConnections).values({
        id: 'conn-without-key',
        tenantId: 'tenant-1',
        ownerId: 'user-owner',
        name: 'Sem chave',
        instance: 'new',
        baseUrl: 'https://baileygate.test',
        apiKeyEncrypted: null,
        phone: null,
        color: '#2563EB',
        status: 'disconnected',
        createdAt: '2025-01-02T00:00:00.000Z',
      }).run();

      migrateDatabase(db);
      expect(db.select({ value: count() }).from(channelConnections).get()?.value).toBe(2);
      expect(sqlite.pragma('foreign_key_check')).toEqual([]);
      expect(sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'channel_connections_owner_idx'").get()).toBeDefined();
    } finally {
      sqlite.close();
    }
  });
});
