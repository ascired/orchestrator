import { randomUUID } from 'node:crypto'
import {
  graphDocumentSchema,
  graphSaveSchema,
  untitledGraphName,
  type GraphDocument,
  type GraphSave,
  type GraphSummary,
} from '@orchestrator/contracts'
import Database from 'better-sqlite3'

type SqliteDatabase = InstanceType<typeof Database>

export type GraphStore = {
  save(input: GraphSave): GraphDocument
  list(): GraphSummary[]
  open(id: string): GraphDocument | null
  remove(id: string): boolean
}

export function createGraphStore(db: SqliteDatabase): GraphStore {
  db.exec(`CREATE TABLE IF NOT EXISTS graphs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    document TEXT NOT NULL
  )`)

  const write = db.prepare(`INSERT INTO graphs (id, name, document)
    VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      document = excluded.document`)
  const readList = db.prepare('SELECT id, name FROM graphs ORDER BY name, id')
  const readOne = db.prepare('SELECT document FROM graphs WHERE id = ?')
  const deleteOne = db.prepare('DELETE FROM graphs WHERE id = ?')

  return {
    save(input: GraphSave) {
      const parsed = graphSaveSchema.parse(input)
      const document = graphDocumentSchema.parse({
        schemaVersion: 1,
        id: parsed.id ?? randomUUID(),
        name: storedName(parsed.name),
        nodes: parsed.nodes,
        edges: parsed.edges,
      })
      write.run(document.id, document.name, JSON.stringify(document))
      return document
    },
    list() {
      return readList.all() as GraphSummary[]
    },
    open(id: string) {
      const row = readOne.get(id) as { document: string } | undefined
      if (!row) return null
      return graphDocumentSchema.parse(JSON.parse(row.document))
    },
    remove(id: string) {
      return deleteOne.run(id).changes > 0
    },
  }
}

function storedName(name: string | undefined): string {
  if (name === undefined || name.trim() === '') return untitledGraphName
  return name
}
