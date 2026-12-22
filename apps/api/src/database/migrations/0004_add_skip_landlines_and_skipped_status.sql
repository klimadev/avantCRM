-- Estado "skipped" no campaign_recipients (422 UNREACHEABLE_TARGET) + skip_landlines nas campanhas.
-- A migração efetiva em runtime vive em database.ts (baseline CREATE TABLE +
-- columnMigrations); este arquivo é o registro versionado equivalente.
ALTER TABLE `campaigns` ADD COLUMN `skip_landlines` INTEGER NOT NULL DEFAULT 0;
-- campaign_recipients: CHECK de status recriado sem NOT NULL via tabla recriada
-- (runtime: relaxNotNull em database.ts) para incluir 'skipped'.
