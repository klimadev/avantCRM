-- Noite: origem comercial do contato + último toque real (contact_touches).
-- A migração efetiva em runtime vive em database.ts (baseline CREATE TABLE +
-- columnMigrations); este arquivo é o registro versionado equivalente.
ALTER TABLE `contacts` ADD COLUMN `origin` text NOT NULL DEFAULT 'Direto';
--> statement-breakpoint
CREATE TABLE `contact_touches` (
  `id` text PRIMARY KEY NOT NULL,
  `tenant_id` text NOT NULL REFERENCES `tenants`(`id`),
  `contact_id` text NOT NULL REFERENCES `contacts`(`id`),
  `channel` text NOT NULL,
  `summary` text NOT NULL DEFAULT '',
  `at` text NOT NULL,
  `actor_id` text
);
--> statement-breakpoint
CREATE INDEX `touches_tenant_contact_idx` ON `contact_touches` (`tenant_id`, `contact_id`);
