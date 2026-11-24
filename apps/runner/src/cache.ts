import Database from 'better-sqlite3'

type SqliteDatabase = InstanceType<typeof Database>

export type CacheStore = {
  get(key: string): unknown | null
  put(key: string, value: unknown): void
}

export function createCacheStore(db: SqliteDatabase): CacheStore {
  db.exec(`CREATE TABLE IF NOT EXISTS cache (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`)
  const read = db.prepare('SELECT value FROM cache WHERE key = ?')
  const write = db.prepare(
    `INSERT INTO cache (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  )

  return {
    get(key) {
      const row = read.get(key) as { value: string } | undefined
      if (!row) return null
      try {
        return JSON.parse(row.value) as unknown
      } catch {
        return null
      }
    },
    put(key, value) {
      write.run(key, JSON.stringify(value))
    },
  }
}
