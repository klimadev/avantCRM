-- Recreate channel_connections with new schema
CREATE TABLE `channel_connections_new` (
  `id` text PRIMARY KEY NOT NULL,
  `tenant_id` text NOT NULL REFERENCES `tenants`(`id`),
  `owner_id` text NOT NULL REFERENCES `users`(`id`),
  `name` text NOT NULL,
  `instance` text NOT NULL,
  `base_url` text NOT NULL,
  `api_key_encrypted` text,
  `phone` text,
  `color` text NOT NULL DEFAULT '#2563EB',
  `status` text NOT NULL DEFAULT 'connecting' CHECK (`status` IN ('connected', 'disconnected', 'error', 'connecting')),
  `created_at` text NOT NULL
);

-- Migrate data: assign owner to user with ALL scope or highest level in tenant
INSERT INTO `channel_connections_new` (`id`, `tenant_id`, `owner_id`, `name`, `instance`, `base_url`, `api_key_encrypted`, `phone`, `color`, `status`, `created_at`)
SELECT
  cc.`id`,
  cc.`tenant_id`,
  (SELECT u.`id` FROM `users` u
   INNER JOIN `roles` r ON r.`id` = u.`role_id`
   WHERE u.`tenant_id` = cc.`tenant_id`
   ORDER BY CASE WHEN r.`data_scope` = 'ALL' THEN 1 ELSE 0 END DESC, r.`level` DESC, u.`id`
   LIMIT 1),
  cc.`name`,
  cc.`instance`,
  cc.`base_url`,
  cc.`api_key_encrypted`,
  NULL,
  '#2563EB',
  cc.`status`,
  cc.`created_at`
FROM `channel_connections` cc;

DROP TABLE `channel_connections`;
ALTER TABLE `channel_connections_new` RENAME TO `channel_connections`;

CREATE INDEX `channel_connections_tenant_idx` ON `channel_connections` (`tenant_id`);
CREATE INDEX `channel_connections_owner_idx` ON `channel_connections` (`owner_id`);