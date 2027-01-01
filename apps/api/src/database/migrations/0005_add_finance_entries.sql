-- Lançamentos do Meu Financeiro persistidos no banco real (substitui o dataset fake do front).
-- A migração efetiva em runtime vive em database.ts (baseline CREATE TABLE IF NOT EXISTS);
-- este arquivo é o registro versionado equivalente.
CREATE TABLE IF NOT EXISTS `finance_entries` (
  `id` TEXT PRIMARY KEY,
  `tenant_id` TEXT NOT NULL REFERENCES `tenants`(`id`),
  `kind` TEXT NOT NULL CHECK(`kind` IN ('statement', 'scheduled', 'recurrence', 'installment')),
  `title` TEXT NOT NULL,
  `entity` TEXT NOT NULL DEFAULT '',
  `category` TEXT NOT NULL DEFAULT 'Serviços',
  `tone` INTEGER NOT NULL DEFAULT 0,
  `type` TEXT NOT NULL CHECK(`type` IN ('in', 'out')),
  `amount_cents` INTEGER NOT NULL CHECK(`amount_cents` > 0),
  `date` TEXT NOT NULL,
  `notes` TEXT NOT NULL DEFAULT '',
  `origin` TEXT NOT NULL DEFAULT 'À vista',
  `frequency` TEXT,
  `interval_days` INTEGER,
  `active` INTEGER NOT NULL DEFAULT 1,
  `cycle_count` INTEGER NOT NULL DEFAULT 0,
  `current` INTEGER,
  `total` INTEGER,
  `status` TEXT,
  `created_by_id` TEXT NOT NULL REFERENCES `users`(`id`),
  `created_at` TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS `finance_entries_tenant_kind_idx` ON `finance_entries` (`tenant_id`, `kind`);
CREATE INDEX IF NOT EXISTS `finance_entries_tenant_date_idx` ON `finance_entries` (`tenant_id`, `date`);
