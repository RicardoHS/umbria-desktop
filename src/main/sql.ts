import Database from 'better-sqlite3-multiple-ciphers'
import { closeSync, existsSync, openSync, readSync } from 'node:fs'
import type { Sql } from '../core/types'

const isPlain = (file: string) => {
  if (!existsSync(file)) return false
  const b = Buffer.alloc(15), f = openSync(file, 'r')
  try { readSync(f, b, 0, 15, 0) } finally { closeSync(f) }
  return b.toString() === 'SQLite format 3'
}

/** Base cifrada entera (ChaCha20-Poly1305), índices de búsqueda y registro de cambios incluidos. */
export function openSql(file: string, key: string): Sql & { close(): void } {
  const plain = isPlain(file), db = new Database(file)
  if (plain) {
    // Copia de una versión anterior sin cifrar.
    db.pragma('wal_checkpoint(truncate)'); db.pragma('journal_mode=delete')
    db.pragma("cipher='chacha20'"); db.pragma(`rekey="x'${key}'"`)
  } else { db.pragma("cipher='chacha20'"); db.pragma(`key="x'${key}'"`) }
  db.pragma('journal_mode=wal'); db.pragma('synchronous=normal'); db.pragma('cache_size=-32000'); db.pragma('secure_delete=fast'); db.pragma('temp_store=memory')
  const cache = new Map<string, Database.Statement>()
  const st = (s: string) => { let x = cache.get(s); if (!x) cache.set(s, (x = db.prepare(s))); return x }
  return {
    exec: (s) => void db.exec(s), run: (s, ...p) => void st(s).run(...p),
    all: (s, ...p) => st(s).all(...p) as any, get: (s, ...p) => st(s).get(...p) as any, close: () => db.close(),
  }
}
