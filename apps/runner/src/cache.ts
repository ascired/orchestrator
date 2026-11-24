import Database from 'better-sqlite3'

type SqliteDatabase = InstanceType<typeof Database>

export type CacheStore = {
  get(key: string): unknown | null
  put(key: string, value: unknown): void
  dropRefsIncluding(sha256: string): void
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
  const listAll = db.prepare('SELECT key, value FROM cache')
  const remove = db.prepare('DELETE FROM cache WHERE key = ?')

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
    dropRefsIncluding(sha256) {
      const rows = listAll.all() as { key: string; value: string }[]
      for (const row of rows) {
        if (!valueRefsSha256(row.value, sha256)) continue
        remove.run(row.key)
      }
    },
  }
}

function valueRefsSha256(raw: string, sha256: string): boolean {
  let value: unknown
  try {
    value = JSON.parse(raw) as unknown
  } catch {
    return false
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const refs = (value as { refs?: unknown }).refs
  if (!Array.isArray(refs)) return false
  return refs.some(
    (ref) =>
      !!ref &&
      typeof ref === 'object' &&
      typeof (ref as { sha256?: unknown }).sha256 === 'string' &&
      (ref as { sha256: string }).sha256 === sha256,
  )
}
