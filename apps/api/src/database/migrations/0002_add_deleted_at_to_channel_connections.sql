-- CONEX-162: soft-delete para conexões WhatsApp (undo restaura o mesmo registro).
-- A migração efetiva em runtime vive em database.ts (columnMigrations +
-- baseline CREATE TABLE + PRAGMA user_version = 6), no padrão do projeto;
-- este arquivo é o registro versionado equivalente para drizzle-kit.
ALTER TABLE `channel_connections` ADD COLUMN `deleted_at` text;
