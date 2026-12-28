import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import updater from 'electron-updater'
import { Updates, type UpdateMode, type UpdateState } from '../src/main/updates'

const pkg = vi.hoisted(() => ({ active: true }))
const web = vi.hoisted(() => ({ open: vi.fn() }))
vi.mock('electron', () => ({ shell: { openExternal: web.open }, app: { isPackaged: true, getVersion: () => '1.0' } }))
vi.mock('node:fs', () => ({ existsSync: () => pkg.active }))
vi.mock('electron-updater', async () => {
  const { EventEmitter } = await import('node:events')
  const autoUpdater = Object.assign(new EventEmitter(), {
    checkForUpdates: vi.fn(async () => ({})), downloadUpdate: vi.fn(async () => []), quitAndInstall: vi.fn(),
  })
  return { default: { autoUpdater } }
})
const u = updater.autoUpdater
let mode: UpdateMode | null, service: Updates, events: UpdateState[]
const oldPath = process.resourcesPath
beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  Object.defineProperty(process, 'resourcesPath', { configurable: true, value: '/prueba' })
  mode = 'ask'
  pkg.active = true
  events = []
  service = new Updates((state) => events.push(state), () => mode, false)
})
afterEach(() => {
  if (oldPath === undefined) Reflect.deleteProperty(process, 'resourcesPath')
  else Object.defineProperty(process, 'resourcesPath', { configurable: true, value: oldPath })
  service.stop()
  u.removeAllListeners()
  vi.useRealTimers()
})
const available = () => u.emit('update-available', { version: '1.1' } as any)

it('sin canal configurado no intenta comprobar, descargar ni instalar', async () => {
  pkg.active = false
  service.start()
  await service.check()
  service.download()
  service.install()
  expect(service.state.state).toBe('off')
  expect(u.checkForUpdates).not.toHaveBeenCalled()
  expect(u.downloadUpdate).not.toHaveBeenCalled()
  expect(u.quitAndInstall).not.toHaveBeenCalled()
})
it('en modo aviso espera confirmación y solo permite instalar al terminar', async () => {
  service.start()
  service.start()
  await vi.advanceTimersByTimeAsync(30_000)
  expect(u.checkForUpdates).toHaveBeenCalledOnce()
  available()
  expect(service.state.state).toBe('available')
  expect(u.autoDownload).toBe(false)
  expect(u.downloadUpdate).not.toHaveBeenCalled()
  service.download()
  service.download()
  expect(u.downloadUpdate).toHaveBeenCalledOnce()
  u.emit('download-progress', { percent: 42.6 } as any)
  expect(service.state.percent).toBe(43)
  service.install()
  expect(u.quitAndInstall).not.toHaveBeenCalled()
  u.emit('update-downloaded', { version: '1.1' } as any)
  service.install()
  expect(u.quitAndInstall).toHaveBeenCalledWith(true, true)
})
it('evita un doble reinicio y recupera el cierre a la bandeja si falla el instalador', () => {
  service.start()
  u.emit('update-downloaded', { version: '1.1' } as any)
  service.install()
  service.install()
  expect(u.quitAndInstall).toHaveBeenCalledOnce()
  expect(service.installing).toBe(true)
  u.emit('error', new Error('fallo del instalador'))
  expect(service.installing).toBe(false)
  expect(service.state.state).toBe('error')
})
it('descarga automáticamente, sin interrumpir al usuario', async () => {
  mode = 'auto'
  service.start()
  await service.check()
  available()
  expect(u.downloadUpdate).toHaveBeenCalledOnce()
  expect(events.at(-1)?.state).toBe('downloading')
  expect(u.autoInstallOnAppQuit).toBe(true)
  expect(u.quitAndInstall).not.toHaveBeenCalled()
})
it('respeta el modo manual y el bloqueo aunque cambien durante la consulta', async () => {
  mode = 'manual'
  service.start()
  await vi.advanceTimersByTimeAsync(7 * 3_600_000)
  expect(u.checkForUpdates).not.toHaveBeenCalled()
  await service.check()
  await service.check()
  expect(u.checkForUpdates).toHaveBeenCalledOnce()
  mode = null
  available()
  service.download()
  expect(u.downloadUpdate).not.toHaveBeenCalled()
  mode = 'auto'
  service.preferencesChanged()
  expect(u.downloadUpdate).toHaveBeenCalledOnce()
})
it('vuelve a consultar a las seis horas aunque se posponga una versión', async () => {
  service.start()
  await vi.advanceTimersByTimeAsync(30_000)
  available()
  await vi.advanceTimersByTimeAsync(6 * 3_600_000)
  expect(u.checkForUpdates).toHaveBeenCalledTimes(2)
  u.emit('update-available', { version: '1.2' } as any)
  expect(service.state.version).toBe('1.2')
  expect(u.downloadUpdate).not.toHaveBeenCalled()
})

it('un fallo sin evento también permite reintentar', async () => {
  service.start()
  vi.mocked(u.checkForUpdates).mockRejectedValueOnce(new Error('sin conexión'))
  await service.check()
  expect(service.state.state).toBe('error')
  await service.check()
  u.emit('update-not-available', { version: '1.0' } as any)
  expect(service.state.state).toBe('idle')
  expect(service.state.message).toBeUndefined()
})
it('en Mac avisa pero no descarga: abre la página de la versión', async () => {
  mode = 'auto'
  service = new Updates((state) => events.push(state), () => mode, true)
  service.start()
  available()
  expect(service.state).toMatchObject({ state: 'available', version: '1.1' })
  service.download()
  expect(u.downloadUpdate).not.toHaveBeenCalled()
  expect(u.autoInstallOnAppQuit).toBe(false)
  expect(web.open).toHaveBeenCalledWith('https://github.com/RicardoHS/umbria-desktop-releases/releases/latest')
})
