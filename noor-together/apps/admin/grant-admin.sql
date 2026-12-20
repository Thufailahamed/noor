-- Grants a role to an existing account. Edit the email, then run from services/api:
--   wrangler d1 execute DB --local --file ../../apps/admin/grant-admin.sql
-- Roles: owner, support, content_editor, content_reviewer, analyst.
INSERT OR REPLACE INTO admin_users (user_id, role_key, created_at)
SELECT id, 'owner', unixepoch() * 1000 FROM users WHERE email = 'admin@example.test';
