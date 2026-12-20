import * as SQLite from 'expo-sqlite';
import { STORAGE_KEYS } from '@/constants';
import { createSerialQueue } from '@/utils/serialQueue';

export type SqlValue = string | number | null;

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Local data is partitioned by an account scope so two accounts (or a guest
 * and an account) can never read each other's cached health data.
 * `demo` matches the Phase 1/2 local demonstration scope.
 */
let activeAccountScope = 'demo';

export function setActiveAccountScope(scope: string): void {
  activeAccountScope = scope || 'demo';
}

export function getActiveAccountScope(): string {
  return activeAccountScope;
}

const SCOPED_TABLES = [
  'meals',
  'hydration_logs',
  'workout_sessions',
  'fasting_logs',
  'notifications',
  'custom_foods',
  'saved_workouts',
  'weight_logs',
  'activity_logs',
  'sleep_logs',
  'sync_queue',
] as const;

const SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS kv_store (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS meals (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL DEFAULT 'demo',
  local_date TEXT NOT NULL,
  payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS hydration_logs (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL DEFAULT 'demo',
  local_date TEXT NOT NULL,
  payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS weight_logs (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL DEFAULT 'demo',
  local_date TEXT NOT NULL,
  payload TEXT NOT NULL,
  UNIQUE (scope, local_date)
);
CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL DEFAULT 'demo',
  local_date TEXT NOT NULL,
  payload TEXT NOT NULL,
  UNIQUE (scope, local_date)
);
CREATE TABLE IF NOT EXISTS sleep_logs (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL DEFAULT 'demo',
  local_date TEXT NOT NULL,
  payload TEXT NOT NULL,
  UNIQUE (scope, local_date)
);
CREATE TABLE IF NOT EXISTS workout_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL DEFAULT 'demo',
  local_date TEXT NOT NULL,
  payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fasting_logs (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL DEFAULT 'demo',
  local_date TEXT NOT NULL,
  payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL DEFAULT 'demo',
  created_at TEXT NOT NULL,
  payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS favorites (
  scope TEXT NOT NULL DEFAULT 'demo',
  food_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (scope, food_id)
);
CREATE TABLE IF NOT EXISTS custom_foods (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL DEFAULT 'demo',
  payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS saved_workouts (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL DEFAULT 'demo',
  payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sync_queue (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL DEFAULT 'demo',
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  payload TEXT NOT NULL
);
`;

async function hasColumn(db: SQLite.SQLiteDatabase, table: string, column: string): Promise<boolean> {
  const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  return columns.some((item) => item.name === column);
}

async function addScopeColumn(db: SQLite.SQLiteDatabase, table: string): Promise<void> {
  if (!(await hasColumn(db, table, 'scope'))) {
    await db.execAsync(`ALTER TABLE ${table} ADD COLUMN scope TEXT NOT NULL DEFAULT 'demo'`);
  }
  await db.execAsync(`CREATE INDEX IF NOT EXISTS ${table}_scope_idx ON ${table} (scope)`);
}

async function rebuildUniqueTable(db: SQLite.SQLiteDatabase, table: string): Promise<void> {
  if (await hasColumn(db, table, 'scope')) return;
  await db.execAsync(`
    ALTER TABLE ${table} RENAME TO ${table}_legacy;
    CREATE TABLE ${table} (
      id TEXT PRIMARY KEY NOT NULL,
      scope TEXT NOT NULL DEFAULT 'demo',
      local_date TEXT NOT NULL,
      payload TEXT NOT NULL,
      UNIQUE (scope, local_date)
    );
    INSERT INTO ${table} (id, scope, local_date, payload)
      SELECT id, 'demo', local_date, payload FROM ${table}_legacy;
    DROP TABLE ${table}_legacy;
  `);
}

async function ensureAccountScopeColumns(db: SQLite.SQLiteDatabase): Promise<void> {
  for (const table of ['weight_logs', 'activity_logs', 'sleep_logs']) {
    await rebuildUniqueTable(db, table);
  }
  if (!(await hasColumn(db, 'favorites', 'scope'))) {
    await db.execAsync(`
      ALTER TABLE favorites RENAME TO favorites_legacy;
      CREATE TABLE favorites (
        scope TEXT NOT NULL DEFAULT 'demo',
        food_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (scope, food_id)
      );
      INSERT OR IGNORE INTO favorites (scope, food_id, created_at)
        SELECT 'demo', food_id, created_at FROM favorites_legacy;
      DROP TABLE favorites_legacy;
    `);
  }
  for (const table of SCOPED_TABLES) {
    if (table === 'weight_logs' || table === 'activity_logs' || table === 'sleep_logs') {
      await db.execAsync(`CREATE INDEX IF NOT EXISTS ${table}_scope_idx ON ${table} (scope)`);
      continue;
    }
    await addScopeColumn(db, table);
  }
  await db.execAsync('CREATE INDEX IF NOT EXISTS meals_scope_date_idx ON meals (scope, local_date)');
  await db.execAsync('CREATE INDEX IF NOT EXISTS hydration_scope_date_idx ON hydration_logs (scope, local_date)');
  await db.execAsync(
    'CREATE INDEX IF NOT EXISTS workout_sessions_scope_date_idx ON workout_sessions (scope, local_date)',
  );
  await db.execAsync('CREATE INDEX IF NOT EXISTS fasting_logs_scope_date_idx ON fasting_logs (scope, local_date)');
  await db.execAsync('CREATE INDEX IF NOT EXISTS sync_queue_scope_status_idx ON sync_queue (scope, status, created_at)');
}

async function openAndMigrate(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(STORAGE_KEYS.databaseName);
  await db.execAsync(SCHEMA);
  await ensureAccountScopeColumns(db);
  return db;
}

export function getLocalDb(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) databasePromise = openAndMigrate();
  return databasePromise;
}

export async function dbRun(sql: string, params: SqlValue[] = []): Promise<void> {
  const db = await getLocalDb();
  await db.runAsync(sql, ...params);
}

export async function dbGetAll<T>(sql: string, params: SqlValue[] = []): Promise<T[]> {
  const db = await getLocalDb();
  return db.getAllAsync<T>(sql, ...params);
}

export async function dbGetFirst<T>(sql: string, params: SqlValue[] = []): Promise<T | null> {
  const db = await getLocalDb();
  return db.getFirstAsync<T>(sql, ...params);
}

export async function kvGet(key: string): Promise<string | null> {
  const row = await dbGetFirst<{ value: string }>('SELECT value FROM kv_store WHERE key = ?', [key]);
  return row?.value ?? null;
}

export async function kvSet(key: string, value: string): Promise<void> {
  await dbRun(
    'INSERT INTO kv_store (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}

export async function kvRemove(key: string): Promise<void> {
  await dbRun('DELETE FROM kv_store WHERE key = ?', [key]);
}

const enqueueKvWrite = createSerialQueue();

/** Zustand-compatible storage backed by the local SQLite key-value table. Writes are serialized. */
export const sqliteStateStorage = {
  getItem: async (name: string): Promise<string | null> => kvGet(name),
  setItem: (name: string, value: string): Promise<void> => enqueueKvWrite(() => kvSet(name, value)),
  removeItem: (name: string): Promise<void> => enqueueKvWrite(() => kvRemove(name)),
};
