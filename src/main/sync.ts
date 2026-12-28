import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID, scrypt } from 'node:crypto'
import { type FSWatcher, watch } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { gunzip, gzip } from 'node:zlib'
import { prune, type SyncItem } from '../core/sync'

/**
 * Notas, borradores y enciclopedia entre los equipos de una misma persona, sin servidor: cada equipo deja su copia
 * cifrada en una carpeta que ya se comparte por otro medio (Syncthing, Dropbox, una memoria USB) y lee las demás.
 * Nadie escribe en el archivo de otro, así que no hay conflictos de archivo.
 */
export interface SyncConfig { folder: string; pass: string; device: string; name: string }
export interface SyncState { on: boolean; folder: string; name: string; at: number; error: string; others: { name: string; at: number }[] }
interface Host {
  owner(): number
  items(): SyncItem[]
  apply(l: SyncItem[]): number
  load(): SyncConfig | null
  save(c: SyncConfig | null): void
  changed(s: SyncState): void
}
const pack = promisify(gzip), unpack = promisify(gunzip) as (b: Buffer, o: object) => Promise<Buffer>
const FILE = /^umbria-([0-9a-f-]{36})\.sync$/, MAGIC = Buffer.from('UMBSYNC1'), MAX = 64 * 2 ** 20
const derive = (pass: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(pass.normalize('NFKC'), salt, 32, { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 2 ** 20 }, (e, k) => (e ? no(e) : ok(k))))

export class Sync {
  private keys = new Map<string, Promise<Buffer>>()
  private salt = randomBytes(16)
  private seen = new Map<string, string>()
  private others = new Map<string, { name: string; at: number }>()
  private wrote = ''
  private at = 0
  private error = ''
  private watcher?: FSWatcher
  private timers: any[] = []
  private soon: any
  private running: Promise<void> | null = null
  private again = false
  private live = 0
  constructor(private host: Host, private every = 60_000, private wait = 4000) {}

  get state(): SyncState { const c = this.host.load(); return { on: !!c, folder: c?.folder ?? '', name: c?.name ?? '', at: this.at, error: this.error, others: [...this.others.values()].sort((a, b) => b.at - a.at) } }
  private key(pass: string, salt: Buffer) {
    const k = `${salt.toString('hex')}|${createHash('sha256').update(pass).digest('hex')}`
    if (!this.keys.has(k)) this.keys.set(k, derive(pass, salt))
    return this.keys.get(k)!
  }
  /** La cabecera (con la sal) va autenticada: no se puede cambiar sin que se note. */
  private async seal(c: SyncConfig, data: unknown) {
    const head = Buffer.concat([MAGIC, this.salt, randomBytes(12)]), x = createCipheriv('aes-256-gcm', await this.key(c.pass, this.salt), head.subarray(24))
    x.setAAD(head)
    const body = Buffer.concat([x.update(await pack(JSON.stringify(data))), x.final()])
    return Buffer.concat([head, x.getAuthTag(), body])
  }
  private async open(pass: string, b: Buffer): Promise<{ owner: number; name: string; at: number; items: SyncItem[] }> {
    if (b.length < 52 || !b.subarray(0, 8).equals(MAGIC)) throw new Error('formato')
    const head = b.subarray(0, 36), x = createDecipheriv('aes-256-gcm', await this.key(pass, b.subarray(8, 24)), head.subarray(24), { authTagLength: 16 })
    x.setAAD(head); x.setAuthTag(b.subarray(36, 52))
    return JSON.parse((await unpack(Buffer.concat([x.update(b.subarray(52)), x.final()]), { maxOutputLength: MAX })).toString())
  }
  private async files(folder: string) { return (await readdir(folder)).filter((f) => FILE.test(f)) }

  /** Comprueba la contraseña con lo que ya haya en la carpeta antes de aceptarla. */
  async enable(folder: string, pass: string, name: string) {
    if (pass.length < 10) throw new Error('Usa al menos 10 caracteres: el archivo puede acabar en un servidor de otros.')
    await mkdir(folder, { recursive: true })
    for (const f of await this.files(folder)) {
      const b = await readFile(join(folder, f)), d = await this.open(pass, b).catch(() => null)
      if (!d) throw new Error('Esta no es la contraseña que usan tus otros equipos en esa carpeta.')
      if (d.owner !== this.host.owner()) throw new Error('En esa carpeta hay datos de otra cuenta. Elige otra.')
    }
    await this.stop()
    this.host.save({ folder, pass, device: randomUUID(), name: name.slice(0, 60) || 'Equipo' })
    this.start()
    await this.run()
    return this.state
  }
  /** Deja de sincronizar y retira el archivo de este equipo; los de los demás no se tocan. */
  async disable() {
    const c = this.host.load()
    await this.stop()
    this.host.save(null)
    if (c) await rm(join(c.folder, `umbria-${c.device}.sync`), { force: true }).catch(() => {})
    this.others.clear(); this.at = 0; this.error = ''
    return this.state
  }
  start() {
    const c = this.host.load()
    if (!c) return
    this.live++
    // Hay carpetas de red que no avisan de los cambios: por eso además se mira cada minuto. Es disco local, no la web.
    try { this.watcher = watch(c.folder, (_, f) => { if (!f || FILE.test(String(f))) this.touch() }); this.watcher.on('error', () => {}) } catch { /* la carpeta puede no estar montada todavía */ }
    this.timers.push(setInterval(() => this.run(), this.every))
    this.run()
  }
  async stop() {
    this.live++
    this.watcher?.close(); this.watcher = undefined
    for (const t of this.timers) clearInterval(t)
    clearTimeout(this.soon); this.timers = []
    await this.running
    this.seen.clear(); this.keys.clear(); this.wrote = ''
  }
  /** Algo ha cambiado aquí o en la carpeta. Se espera un poco para no escribir a cada letra. */
  touch() { clearTimeout(this.soon); if (this.host.load()) this.soon = setTimeout(() => this.run(), this.wait) }
  run(): Promise<void> {
    if (this.running) { this.again = true; return this.running }
    return (this.running = (async () => { do { this.again = false; await this.pass() } while (this.again) })().finally(() => { this.running = null }))
  }
  private async pass() {
    const c = this.host.load(), turn = this.live, owner = this.host.owner()
    if (!c || !owner) return
    const gone = () => turn !== this.live || owner !== this.host.owner(), before = JSON.stringify(this.state)
    let bad = ''
    try {
      const own = `umbria-${c.device}.sync`, names = await this.files(c.folder)
      for (const f of names) {
        if (f === own) continue
        const s = await stat(join(c.folder, f)), sig = `${s.mtimeMs}:${s.size}`
        if (this.seen.get(f) === sig || s.size > MAX) continue
        // Un archivo a medio copiar no se abre: se vuelve a intentar en la siguiente vuelta.
        const d = await this.open(c.pass, await readFile(join(c.folder, f))).catch(() => null)
        if (gone()) return
        if (!d) { bad = 'No se puede leer la copia de otro equipo. Puede estar a medio copiar o usar otra contraseña.'; continue }
        this.seen.set(f, sig)
        if (d.owner !== owner) { bad = 'En la carpeta hay datos de otra cuenta. Se han ignorado.'; continue }
        this.host.apply(d.items)
        this.others.set(f, { name: String(d.name).slice(0, 60), at: Number(d.at) || 0 })
      }
      for (const f of this.others.keys()) if (!names.includes(f)) { this.others.delete(f); this.seen.delete(f) }
      const items = prune(this.host.items()), hash = createHash('sha256').update(JSON.stringify(items)).digest('hex')
      if (hash !== this.wrote || !names.includes(own)) {
        const data = await this.seal(c, { owner, name: c.name, at: Date.now(), items })
        if (gone()) return
        await writeFile(join(c.folder, `.${own}.tmp`), data, { mode: 0o600 })
        await rename(join(c.folder, `.${own}.tmp`), join(c.folder, own))
        this.wrote = hash
      }
      this.at = Date.now()
    } catch (e: any) { bad = e.code === 'ENOENT' ? 'No se encuentra la carpeta. ¿Está conectada la unidad?' : e.code === 'EACCES' || e.code === 'EPERM' ? 'No hay permiso para escribir en la carpeta.' : e.code === 'ENOSPC' ? 'No queda espacio en la carpeta.' : 'No se ha podido sincronizar.' }
    this.error = bad
    if (!gone() && JSON.stringify(this.state) !== before) this.host.changed(this.state)
  }
}
