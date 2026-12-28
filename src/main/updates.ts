import { app, shell } from 'electron'
import updater from 'electron-updater'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export interface UpdateState { state: 'off' | 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'error'; version?: string; percent?: number; message?: string; at?: number; current: string; manualInstall?: boolean }
const RELEASES = 'https://github.com/RicardoHS/umbria-desktop-releases/releases/latest'
export type UpdateMode = 'auto' | 'ask' | 'manual'

// Solo los paquetes verificados con Developer ID pueden instalar la actualización de Mac.
declare const __MAC_SIGNED__: boolean
const MANUAL = process.platform === 'darwin' && !(typeof __MAC_SIGNED__ !== 'undefined' && __MAC_SIGNED__)

/** El canal lo determina el paquete. Solo se consulta el ajuste después de desbloquear los datos. */
export class Updates {
  state: UpdateState = { state: 'off', current: app.getVersion() }
  private timer?: ReturnType<typeof setTimeout>
  private started = false
  private restarting = false
  get installing() { return this.restarting }
  constructor(private emit: (s: UpdateState) => void, private mode: () => UpdateMode | null, private byHand = MANUAL) {
    this.state.manualInstall = byHand
  }

  private set(s: Omit<UpdateState, 'current'>) {
    this.state = { current: this.state.current, manualInstall: this.byHand, ...s }
    this.emit(this.state)
  }
  private failed = (e: Error) => {
    this.restarting = false
    if (this.state.state === 'error') return
    this.set({ state: 'error', message: /404|no published versions/i.test(e.message) ? 'Todavía no hay versiones publicadas.' : 'No se ha podido actualizar. Vuelve a intentarlo más tarde.' })
  }
  start() {
    if (this.started || !app.isPackaged || !existsSync(join(process.resourcesPath, 'app-update.yml'))) return
    this.started = true
    const u = updater.autoUpdater
    u.logger = null
    // Se decide al recibir la respuesta. El usuario puede cambiar de modo o bloquear la app durante la consulta.
    u.autoDownload = false
    u.autoInstallOnAppQuit = !this.byHand
    u.on('update-available', (i) => {
      this.set({ state: 'available', version: i.version })
      this.preferencesChanged()
    })
    u.on('update-not-available', () => this.set({ state: 'idle', at: Date.now() }))
    u.on('download-progress', (p) => {
      if (this.state.state === 'downloading') this.set({ ...this.state, percent: Math.min(100, Math.max(0, Math.round(p.percent))) })
    })
    u.on('update-downloaded', (i) => this.set({ state: 'ready', version: i.version }))
    u.on('error', this.failed)
    this.set({ state: 'idle' })
    const tick = () => {
      const mode = this.mode()
      if (mode && mode !== 'manual') void this.check()
      this.timer = setTimeout(tick, 6 * 3_600_000)
    }
    this.timer = setTimeout(tick, 30_000)
  }
  preferencesChanged() {
    if (!this.byHand && this.state.state === 'available' && this.mode() === 'auto') this.download()
  }
  async check() {
    if (!this.mode() || !['idle', 'error', 'available'].includes(this.state.state)) return this.state
    this.set({ state: 'checking' })
    try {
      const result = await updater.autoUpdater.checkForUpdates()
      if (!result && this.state.state === 'checking') this.set({ state: 'off' })
    } catch (e) { this.failed(e as Error) }
    return this.state
  }
  async download() {
    if (!this.mode() || this.state.state !== 'available') return
    if (this.byHand) return shell.openExternal(RELEASES)
    this.set({ ...this.state, state: 'downloading', percent: 0 })
    try { await updater.autoUpdater.downloadUpdate() }
    catch (e) { this.failed(e as Error) }
  }
  install() {
    if (this.restarting || this.state.state !== 'ready' || !this.mode()) return
    // El instalador puede avisar de un fallo después de que quitAndInstall haya regresado.
    this.restarting = true
    try { updater.autoUpdater.quitAndInstall(true, true) }
    catch (e) { this.failed(e as Error) }
  }
  stop() { clearTimeout(this.timer) }
}
