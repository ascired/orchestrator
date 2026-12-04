import {
  tierNames,
  tierRouteSchema,
  type TierRoute,
} from '@orchestrator/contracts'
import Database from 'better-sqlite3'

type SqliteDatabase = InstanceType<typeof Database>

export type TierRouteStore = {
  set(route: TierRoute): TierRoute
  setMany(routes: readonly TierRoute[]): TierRoute[]
  list(): TierRoute[]
  credentialPresent(): boolean
  readCredential(): string | null
  setCredential(secret: string): void
  clearCredential(): void
}

export function createTierRouteStore(db: SqliteDatabase): TierRouteStore {
  db.exec(`CREATE TABLE IF NOT EXISTS tier_routes (
    tier TEXT PRIMARY KEY,
    mode TEXT NOT NULL,
    target TEXT NOT NULL,
    concurrency INTEGER,
    model TEXT,
    imageEndpoint TEXT
  )`)
  const columns = db.prepare('PRAGMA table_info(tier_routes)').all() as { name: string }[]
  if (!columns.some((column) => column.name === 'model')) {
    db.exec('ALTER TABLE tier_routes ADD COLUMN model TEXT')
  }
  db.exec(`UPDATE tier_routes SET model = 'local' WHERE mode = 'local' AND (model IS NULL OR trim(model) = '')`)
  db.exec(`UPDATE tier_routes SET model = NULL WHERE mode = 'openrouter'`)
  if (!columns.some((column) => column.name === 'imageEndpoint')) {
    db.exec('ALTER TABLE tier_routes ADD COLUMN imageEndpoint TEXT')
  }
  db.exec(
    `UPDATE tier_routes SET imageEndpoint = 'images' WHERE tier = 'image' AND (imageEndpoint IS NULL OR trim(imageEndpoint) = '')`,
  )
  db.exec(`UPDATE tier_routes SET imageEndpoint = NULL WHERE tier != 'image'`)
  db.exec(`CREATE TABLE IF NOT EXISTS openrouter_credential (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    secret TEXT NOT NULL
  )`)

  const writeRoute = db.prepare(`INSERT INTO tier_routes (tier, mode, target, concurrency, model, imageEndpoint)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(tier) DO UPDATE SET
      mode = excluded.mode,
      target = excluded.target,
      concurrency = excluded.concurrency,
      model = excluded.model,
      imageEndpoint = excluded.imageEndpoint`)
  const readRoutes = db.prepare('SELECT tier, mode, target, concurrency, model, imageEndpoint FROM tier_routes')
  const readRoute = db.prepare(
    'SELECT tier, mode, target, concurrency, model, imageEndpoint FROM tier_routes WHERE tier = ?',
  )
  const removeRoute = db.prepare('DELETE FROM tier_routes WHERE tier = ?')
  const readCredential = db.prepare('SELECT id FROM openrouter_credential WHERE id = 1')
  const readSecret = db.prepare('SELECT secret FROM openrouter_credential WHERE id = 1')
  const writeCredential = db.prepare(`INSERT INTO openrouter_credential (id, secret)
    VALUES (1, ?)
    ON CONFLICT(id) DO UPDATE SET secret = excluded.secret`)
  const removeCredential = db.prepare('DELETE FROM openrouter_credential WHERE id = 1')

  return {
    set(route) {
      writeRoute.run(
        route.tier,
        route.mode,
        route.target,
        route.concurrency,
        route.model,
        route.imageEndpoint,
      )
      return route
    },
    setMany(routes) {
      const ready: TierRoute[] = []
      for (const route of routes) {
        const parsed = tierRouteSchema.safeParse(route)
        if (!parsed.success) {
          throw new Error('invalid')
        }
        ready.push(parsed.data)
      }
      const previous = ready.map(
        (route) => readRoute.get(route.tier) as TierRoute | undefined,
      )
      const apply = db.transaction(() => {
        for (const route of ready) {
          writeRoute.run(
            route.tier,
            route.mode,
            route.target,
            route.concurrency,
            route.model,
            route.imageEndpoint,
          )
        }
      })
      try {
        apply()
      } catch (error) {
        const undo = db.transaction(() => {
          for (let index = 0; index < ready.length; index += 1) {
            const before = previous[index]
            const tier = ready[index]?.tier
            if (!tier) continue
            if (!before) removeRoute.run(tier)
            else {
              writeRoute.run(
                before.tier,
                before.mode,
                before.target,
                before.concurrency,
                before.model,
                before.imageEndpoint,
              )
            }
          }
        })
        undo()
        throw error
      }
      return ready
    },
    list() {
      const rows = readRoutes.all() as TierRoute[]
      return rows
        .map((row) => tierRouteSchema.parse(row))
        .sort((left, right) => tierNames.indexOf(left.tier) - tierNames.indexOf(right.tier))
    },
    credentialPresent() {
      return readCredential.get() !== undefined
    },
    readCredential() {
      const row = readSecret.get() as { secret: string } | undefined
      return row?.secret ?? null
    },
    setCredential(secret) {
      if (secret === '') return
      writeCredential.run(secret)
    },
    clearCredential() {
      removeCredential.run()
    },
  }
}
