CREATE TABLE reward_accounts (
  couple_id TEXT PRIMARY KEY REFERENCES couples(id) ON DELETE CASCADE,
  coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
-- Append only. reward_accounts is maintained by the trigger below.
CREATE TABLE reward_transactions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  currency TEXT NOT NULL CHECK (currency IN ('coins','xp')),
  amount INTEGER NOT NULL CHECK (amount <> 0),
  reason TEXT NOT NULL,
  dedupe_key TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (couple_id, dedupe_key)
);
CREATE INDEX reward_transactions_couple_id_created_at ON reward_transactions(couple_id, created_at);
CREATE TRIGGER reward_apply AFTER INSERT ON reward_transactions BEGIN
  INSERT INTO reward_accounts (couple_id) VALUES (NEW.couple_id) ON CONFLICT DO NOTHING;
  UPDATE reward_accounts SET
    coins = coins + CASE WHEN NEW.currency='coins' THEN NEW.amount ELSE 0 END,
    xp = xp + CASE WHEN NEW.currency='xp' THEN NEW.amount ELSE 0 END,
    updated_at = NEW.created_at
  WHERE couple_id = NEW.couple_id;
END;
CREATE TABLE reward_definitions (
  key TEXT PRIMARY KEY,
  currency TEXT NOT NULL,
  amount INTEGER NOT NULL,
  daily_limit INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE achievements (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  scope TEXT NOT NULL CHECK (scope IN ('user','couple')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE user_achievements (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (user_id, achievement_id)
);
CREATE TABLE couple_achievements (
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (couple_id, achievement_id)
);
CREATE TABLE subscription_products (
  id TEXT PRIMARY KEY,
  period TEXT NOT NULL CHECK (period IN ('month','year')),
  price_usd_cents INTEGER NOT NULL,
  entitlements TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
-- Owned by the purchaser. Couple access is derived at read time, so it follows linking and unlinking.
CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES subscription_products(id),
  store TEXT NOT NULL,
  environment TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active','grace','billing_retry','expired','refunded')),
  period_end INTEGER NOT NULL,
  last_event_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX subscriptions_user_id ON subscriptions(user_id);
CREATE TABLE entitlements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('grant','purchase')),
  expires_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (user_id, code, source)
);
CREATE TABLE digital_products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  store_product_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','retired')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE purchases (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  store TEXT NOT NULL,
  store_transaction_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('completed','refunded')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX purchases_user_id ON purchases(user_id);
CREATE TABLE purchase_items (
  id TEXT PRIMARY KEY,
  purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES digital_products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX purchase_items_purchase_id ON purchase_items(purchase_id);
CREATE TABLE webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  type TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE billing_events (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  webhook_id TEXT REFERENCES webhook_events(id),
  type TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX billing_events_user_id ON billing_events(user_id);
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  route TEXT,
  read_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX notifications_user_id_created_at ON notifications(user_id, created_at);
CREATE TABLE notification_preferences (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  PRIMARY KEY (user_id, category)
);
CREATE TABLE push_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('ios','android')),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX push_tokens_user_id ON push_tokens(user_id);
CREATE TABLE notification_delivery_logs (
  id TEXT PRIMARY KEY,
  notification_id TEXT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('sent','skipped','failed')),
  detail TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX notification_delivery_logs_notification_id ON notification_delivery_logs(notification_id);
CREATE TABLE ai_consents (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  granted INTEGER NOT NULL DEFAULT 0 CHECK (granted IN (0,1)),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE ai_conversations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX ai_conversations_user_id ON ai_conversations(user_id);
CREATE TABLE ai_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant')),
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX ai_messages_conversation_id ON ai_messages(conversation_id);
CREATE TABLE ai_usage_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  units INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX ai_usage_events_user_id_created_at ON ai_usage_events(user_id, created_at);
CREATE TABLE admin_roles (
  key TEXT PRIMARY KEY
);
CREATE TABLE admin_permissions (
  role_key TEXT NOT NULL REFERENCES admin_roles(key) ON DELETE CASCADE,
  permission TEXT NOT NULL,
  PRIMARY KEY (role_key, permission)
);
CREATE TABLE admin_users (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL REFERENCES admin_roles(key),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
-- actor_id and target_id are plain text so the trail survives account deletion.
CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX audit_logs_created_at ON audit_logs(created_at);
CREATE TABLE feature_flags (
  key TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  description TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE app_configuration (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE content_reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE support_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE data_export_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX data_export_requests_user_id ON data_export_requests(user_id);
CREATE TABLE account_deletion_requests (
  id TEXT PRIMARY KEY,
  user_ref TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
