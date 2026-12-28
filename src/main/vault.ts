import { safeStorage } from 'electron'
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'

/**
 * Custodia la clave que cifra la base de datos local.
 * os:   la guarda el llavero del sistema (Keychain, DPAPI, GNOME Keyring, KWallet).
 * pass: se deriva de una contraseña que solo sabe el usuario y se pide al abrir.
 * file: el equipo no tiene llavero; la clave queda en un archivo que solo puede leer su usuario.
 */
export type VaultMode = 'os' | 'pass' | 'file'
interface Stored { v: 1; mode: VaultMode; data: string; salt?: string }

/** Lo que se espera al llavero antes de seguir sin él. */
const PATIENCE = 8000
const SCRYPT = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 2 ** 20 }
const seal = (key: Buffer, secret: Buffer) => {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', secret, iv)
  const body = Buffer.concat([c.update(key), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64')
}
const unseal = (data: string, secret: Buffer) => {
  const b = Buffer.from(data, 'base64'), d = createDecipheriv('aes-256-gcm', secret, b.subarray(0, 12))
  d.setAuthTag(b.subarray(12, 28))
  return Buffer.concat([d.update(b.subarray(28)), d.final()])
}

export class Vault {
  private key: Buffer | null = null
  constructor(private file: string) {}

  private read(): Stored | null { return existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')) : null }
  private write(s: Stored) {
    // Se escribe aparte y se renombra: un corte a medias no puede dejar los datos sin clave.
    writeFileSync(`${this.file}.tmp`, JSON.stringify(s), { mode: 0o600 })
    renameSync(`${this.file}.tmp`, this.file)
  }
  get mode(): VaultMode | null { return this.read()?.mode ?? null }
  get locked() { return !this.key && this.mode === 'pass' }

  private async keychain() {
    if (process.platform === 'linux' && ['basic_text', 'unknown'].includes(safeStorage.getSelectedStorageBackend())) return false
    return safeStorage.isAsyncEncryptionAvailable()
  }
  private toFile(key: Buffer) { this.write({ v: 1, mode: 'file', data: key.toString('hex') }) }
  /** Entrega la clave al llavero. Puede tardar lo que el usuario tarde en desbloquearlo, o no terminar nunca. */
  private async toKeychain(key: Buffer) {
    if (!(await this.keychain())) return false
    const data = (await safeStorage.encryptStringAsync(key.toString('hex'))).toString('base64')
    // Mientras se esperaba se pudo poner una contraseña: esa manda.
    if (this.mode !== 'pass') this.write({ v: 1, mode: 'os', data })
    return true
  }
  /** Con el llavero sin contestar no se deja a nadie fuera: se guarda en archivo y se cambia cuando conteste. */
  private async store(key: Buffer) {
    const kept = this.toKeychain(key).catch(() => false)
    const done = await Promise.race([kept, new Promise<null>((r) => setTimeout(() => r(null), PATIENCE))])
    if (!done && this.mode !== 'os') this.toFile(key)
  }
  /** Clave en hexadecimal, o null si hace falta la contraseña. */
  async open(): Promise<string | null> {
    if (this.key) return this.key.toString('hex')
    const s = this.read()
    if (!s) { this.key = randomBytes(32); await this.store(this.key) }
    else if (s.mode === 'pass') return null
    else if (s.mode === 'file') {
      this.key = Buffer.from(s.data, 'hex')
      this.toKeychain(this.key).catch(() => {}) // si ahora hay llavero, se muda a él sin hacer esperar
    } else this.key = Buffer.from((await safeStorage.decryptStringAsync(Buffer.from(s.data, 'base64'))).result, 'hex')
    return this.key!.toString('hex')
  }
  unlock(pass: string): boolean {
    const s = this.read()
    if (s?.mode !== 'pass') return !!this.key
    try { this.key = unseal(s.data, scryptSync(pass, Buffer.from(s.salt!, 'base64'), 32, SCRYPT)); return true } catch { return false }
  }
  /** Pone, cambia o quita la contraseña. La base no se vuelve a cifrar: solo cambia cómo se guarda su clave. */
  async setPass(pass: string | null) {
    if (!this.key) throw new Error('Desbloquea antes la aplicación.')
    if (!pass) { this.toFile(this.key); return this.store(this.key) }
    if (pass.length < 8) throw new Error('Usa al menos 8 caracteres.')
    const salt = randomBytes(16)
    this.write({ v: 1, mode: 'pass', data: seal(this.key, scryptSync(pass, salt, 32, SCRYPT)), salt: salt.toString('base64') })
  }
  lock() { if (this.mode === 'pass') { this.key?.fill(0); this.key = null } }
}
