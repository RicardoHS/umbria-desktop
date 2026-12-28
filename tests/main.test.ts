import Database from 'better-sqlite3-multiple-ciphers'
import { mkdtempSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const ring = { on: false }
vi.mock('electron', () => ({
  safeStorage: {
    getSelectedStorageBackend: () => (ring.on ? 'gnome_libsecret' : 'basic_text'), isAsyncEncryptionAvailable: async () => ring.on,
    encryptStringAsync: async (s: string) => Buffer.from([...s].reverse().join('')), decryptStringAsync: async (b: Buffer) => ({ result: [...b.toString()].reverse().join('') }),
  },
}))
const { Vault } = await import('../src/main/vault')
const { openSql } = await import('../src/main/sql')
const { Socket } = await import('../src/main/socket')
const dir = () => mkdtempSync(join(tmpdir(), 'umbria-'))

// ---------- clave y base cifrada ----------
it('la contraseña protege la clave, no se guarda y se puede cambiar o quitar', async () => {
  const f = join(dir(), 'vault.json'), v = new Vault(f), key = (await v.open())!
  await v.setPass('corcho lluvia')
  expect(readFileSync(f, 'utf8')).not.toContain(key)
  expect(readFileSync(f, 'utf8')).not.toContain('corcho')
  // Windows protege los archivos mediante ACL, sin los bits de acceso de grupo POSIX.
  if (process.platform !== 'win32') expect(statSync(f).mode & 0o077).toBe(0)
  const again = new Vault(f)
  expect(await again.open()).toBeNull()
  expect(again.unlock('otra cosa')).toBe(false)
  expect(again.unlock('corcho lluvia')).toBe(true)
  expect(await again.open()).toBe(key)
  await expect(again.setPass('corta')).rejects.toThrow('8 caracteres')
  await again.setPass(null)
  expect(await new Vault(f).open()).toBe(key)
})
it('al aparecer un llavero, la clave deja de estar en el archivo', async () => {
  ring.on = false
  const f = join(dir(), 'vault.json'), key = await new Vault(f).open()
  expect(JSON.parse(readFileSync(f, 'utf8')).mode).toBe('file')
  ring.on = true
  expect(await new Vault(f).open()).toBe(key)
  // Se muda sin hacer esperar a quien abre la aplicación.
  await vi.waitFor(() => expect(JSON.parse(readFileSync(f, 'utf8')).mode).toBe('os'))
  expect(await new Vault(f).open()).toBe(key)
  ring.on = false
})
it('cifra una base anterior sin perder datos y no abre con otra clave', () => {
  const f = join(dir(), 'u.db'), old = new Database(f), key = 'ab'.repeat(32)
  old.exec("pragma journal_mode=wal; create table t(x); insert into t values('secreto de prueba')"); old.close()
  expect(readFileSync(f).includes('secreto de prueba')).toBe(true)
  openSql(f, key).close()
  expect(readFileSync(f).includes('secreto de prueba')).toBe(false)
  const s = openSql(f, key)
  expect(s.get('select x from t')).toEqual({ x: 'secreto de prueba' }); s.close()
  expect(() => openSql(f, 'cd'.repeat(32))).toThrow()
})

// ---------- tiempo real ----------
class Fake {
  static all: Fake[] = []
  readyState = 1; sent: string[] = []
  onmessage?: (m: { data: string }) => void; onclose?: () => void
  constructor(public url: string) { Fake.all.push(this) }
  send(s: string) { this.sent.push(s) }
  close() { this.readyState = 3 }
  get(s: string) { this.onmessage!({ data: s }) }
}
const tick = () => vi.advanceTimersByTimeAsync(0)
beforeEach(() => { vi.useFakeTimers(); Fake.all = [] })
afterEach(() => { vi.useRealTimers() })
const make = () => new Socket('https://s.test', async () => ({ auth: 'x' }), () => {}, (u) => new Fake(u) as any)

it('une el espacio, encola hasta estar listo y empareja las respuestas', async () => {
  const s = make(), got: any[] = []
  s.on('/chat', 'hola', (...a) => got.push(a)); await tick()
  const [w] = Fake.all
  expect(w.url).toBe('wss://s.test/socket.io/?auth=x&EIO=3&transport=websocket')
  s.emit('/chat', 'pide', [{ a: 1 }], (r) => got.push(['ack', r]))
  w.get('0{"pingInterval":25000,"pingTimeout":5000}')
  expect(w.sent).toEqual(['40/chat?auth=x,'])
  w.get('40/chat,')
  expect(w.sent[1]).toBe('42/chat,1["pide",{"a":1}]')
  w.get('43/chat,1[{"ok":true}]'); w.get('42/chat,["hola","ñ, [1]"]')
  expect(got).toEqual([['ack', { ok: true }], ['ñ, [1]']])
})
it('si el servidor no contesta al latido, reconecta cada vez más despacio', async () => {
  const s = make(); s.on('/n', 'x', () => {}); await tick()
  Fake.all[0].get('0{"pingInterval":25000,"pingTimeout":5000}'); Fake.all[0].get('40/n,')
  await vi.advanceTimersByTimeAsync(30_001)
  expect(s.up).toBe(false)
  const gaps: number[] = []
  for (let i = 0; i < 9; i++) {
    const n = Fake.all.length; let t = 0
    while (Fake.all.length === n && t < 400_000) { await vi.advanceTimersByTimeAsync(500); t += 500 }
    gaps.push(t); Fake.all.at(-1)!.onclose!()
  }
  expect(gaps[0]).toBeLessThan(3100) // 2 s con un 30 % de azar, medido a saltos de medio segundo
  expect(gaps[8]).toBeGreaterThan(80_000)
  expect(Math.max(...gaps)).toBeLessThan(160_000)
  s.close(); const n = Fake.all.length
  await vi.advanceTimersByTimeAsync(400_000)
  expect(Fake.all.length).toBe(n)
})
