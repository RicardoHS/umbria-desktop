import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, nativeTheme, net, Notification, powerMonitor, protocol, screen, session, shell, Tray } from 'electron'
import { hostname, release } from 'node:os'
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, normalize, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import dot from '../../build/dot.png?asset'
import trayIcon from '../../build/tray.png?asset'
import trayMac from '../../build/trayTemplate@2x.png?asset'
import { ALERTS, notices, turnNotice, type Alerts, type Notice } from '../core/alerts'
import { Backend, EXPOSED } from '../core/backend'
import { route } from '../ui/lib/route'
import { Realtime } from './chat'
import { webShortcut } from '../core/shortcuts'
import { register } from '../core/register'
import { requestReset } from '../core/recover'
import { fetchImage, saveDownload, saveEpub, savePdf } from './files'
import { prepareLinux } from './linux'
import { guardCookies, restoreCookies } from './session'
import { openSql } from './sql'
import { Sync } from './sync'
import { electronTransport, isUmbria, ORIGIN } from './transport'
import { Updates } from './updates'
import { Vault } from './vault'

prepareLinux()
const UI = join(import.meta.dirname, '../ui')
const DEV = process.env['ELECTRON_RENDERER_URL']
const PARTITION = 'persist:umbria'
const ISSUES = 'https://github.com/RicardoHS/umbria-desktop/issues'
const MAC = process.platform === 'darwin', WIN = process.platform === 'win32'

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])
if (process.env['UMBRIA_DATA']) app.setPath('userData', process.env['UMBRIA_DATA'])
if (WIN) app.setAppUserModelId('com.comunidadumbria.desktop')
const first = app.requestSingleInstanceLock()
if (!first) app.quit()

// Electron mete el nombre del programa en el User-Agent; aquí se deja solo el motor.
app.userAgentFallback = app.userAgentFallback.replace(`${app.name}/${app.getVersion()} `, '')

let win: BrowserWindow | null = null
let tray: Tray | null = null
let vault: Vault
/** Todo lo que necesita la base abierta. Es null mientras la aplicación está bloqueada. */
let on: { backend: Backend; live: Realtime; sync: Sync; cookies: Awaited<ReturnType<typeof restoreCookies>>; close: () => Promise<void> } | null = null
let fault = ''
/** Se resuelve cuando se sabe si los datos están abiertos, bloqueados o fallan. El llavero puede tardar: a veces pregunta al usuario. */
let booted: Promise<void> = Promise.resolve()
let quitting = false
const updates = new Updates((s) => send('update', s), () => on ? on.backend.pref('updates') ?? 'auto' : null)

const send = (e: string, p?: any) => { if (win && !win.isDestroyed()) win.webContents.send('event', e, p) }
const show = () => { if (!win) createWindow(); else { win.show(); win.focus() } }
/** Alguien está mirando la ventana. Oculta o minimizada no cuenta, aunque el sistema aún le atribuya el foco. */
const watched = () => !!win && win.isVisible() && !win.isMinimized() && win.isFocused()
const alerts = (): Alerts => ({ ...ALERTS, ...on?.backend.pref('alerts') })

// ---------- avisos ----------
function notify(n: Notice) {
  if (!Notification.isSupported()) return
  const x = new Notification({ title: n.title, body: n.body, silent: !alerts().sound })
  const signal = on?.backend.net.signal
  const dismiss = () => x.close()
  signal?.addEventListener('abort', dismiss, { once: true })
  x.once('close', () => signal?.removeEventListener('abort', dismiss))
  x.on('click', () => { if (!signal?.aborted) { show(); send('open', n.open) } })
  x.show()
}
let pmBefore = -1
function badge(games: any[], pms: number) {
  const n = games.reduce((a: number, g: any) => a + g.unread, 0) + pms
  app.setBadgeCount(n)
  if (WIN) win?.setOverlayIcon(n ? nativeImage.createFromPath(dot) : null, n ? `${n} sin leer` : '')
  tray?.setToolTip(n ? `Umbría: ${n} sin leer` : 'Umbría')
  if (MAC) tray?.setTitle(n ? String(n) : '')
}
function emit(event: string, payload?: any) {
  const away = !watched()
  if (event === 'pref' && payload?.k === 'updates') updates.preferencesChanged()
  if (event === 'arrived' && away) for (const n of notices(payload, alerts())) notify(n)
  if (event === 'turns' && away) { const n = turnNotice(payload.due, alerts()); if (n) notify(n) }
  if ((event === 'delivered' || event === 'rejected') && away && alerts().on)
    notify({ title: event === 'delivered' ? 'Mensaje enviado' : 'Un mensaje no ha salido', body: alerts().preview ? payload.title : event === 'delivered' ? 'Ha salido un mensaje que estaba en cola.' : 'Ábrelo para revisarlo.', open: { kind: 'scene', game: payload.game, scene: payload.scene, title: payload.title } })
  if (event === 'drafts' || event.startsWith('wiki:') || (event === 'pref' && String(payload?.k).startsWith('notes:'))) on?.sync.touch()
  if (event === 'pm') {
    const n = payload.contadores?.sin_leer?.entrada ?? 0
    if (pmBefore >= 0 && n > pmBefore && away && alerts().pm) {
      const c = payload.conversaciones?.find((x: any) => x.no_leidos), who = c?.participantes?.filter((x: any) => x.id !== on?.backend.user?.id).map((x: any) => x.nombre).join(', ')
      // Se reutilizan las reglas de silencio y vista previa de los mensajes de partida.
      if (notices([{ game: 0, gameTitle: '', scene: 0, title: '', n: 1 }], { ...alerts(), on: true }).length)
        notify({ title: 'Mensaje privado', body: alerts().preview && who ? `${who}: ${c.asunto}` : 'Tienes un mensaje nuevo', open: { kind: 'inbox', title: 'Mensajes' } })
    }
    pmBefore = n
  }
  if ((event === 'games' || event === 'pm') && on) badge(on.backend.games(), Math.max(0, pmBefore))
  if (event === 'session' && on) {
    on.live.close()
    const { sync } = on
    sync.stop().then(() => { if (on?.sync === sync && on.backend.user) sync.start() })
    pmBefore = -1
    badge([], 0)
    if (payload) {
      on.cookies.save().catch(() => {})
      on.live.listen()
    }
  }
  send(event, payload)
}

// ---------- abrir y bloquear los datos ----------
async function unlock(key: string) {
  mkdirSync(app.getPath('userData'), { recursive: true })
  const sql = openSql(join(app.getPath('userData'), 'umbria.db'), key), ses = session.fromPartition(PARTITION)
  const backend: Backend = new Backend(sql, transport, emit, () => cookies.clear())
  const cookies = await restoreCookies(ses, backend.db), live = new Realtime(ses, backend, emit)
  // La contraseña de la carpeta vive en la base cifrada, fuera de las preferencias que puede leer la interfaz.
  const owner = () => backend.user?.id ?? 0
  const sync = new Sync({
    owner, items: () => backend.syncItems(), apply: (l) => backend.syncApply(l),
    load: () => (owner() ? backend.db.kv(`sync:${owner()}`)?.v ?? null : null), save: (c) => { backend.db.setKv(`sync:${owner()}`, c) }, changed: (s) => send('sync', s),
  })
  on = { backend, live, cookies, sync, close: async () => {
    backend.stop()
    await sync.stop()
    live.close()
    pmBefore = -1
    badge([], 0)
    try { await cookies.detach() } finally { sql.close() }
  } }
  // macOS usa el corrector del sistema y no admite elegir idioma.
  spell(backend.pref('spell') ?? ['es-ES'])
  zoom()
  nativeTheme.themeSource = backend.pref('theme') ?? 'system'
  backend.focused = watched()
  if (backend.user) {
    pmBefore = backend.pmCount(-1)
    badge(backend.games(), Math.max(0, pmBefore))
    live.listen()
    sync.start()
  }
  backend.start().catch(() => {})
  updates.start()
  updates.preferencesChanged()
}
let transport: ReturnType<typeof electronTransport>
async function lock() {
  if (vault.mode !== 'pass' || !on) return
  const o = on
  on = null
  await o.close().catch(() => {})
  vault.lock()
  const ses = session.fromPartition(PARTITION)
  await ses.clearStorageData({ storages: ['cookies'] })
  win?.webContents.reload()
}
const spell = (langs: string[]) => { if (!MAC) for (const s of [session.defaultSession, session.fromPartition(PARTITION)]) s.setSpellCheckerLanguages(langs) }

// ---------- inicio con el sistema ----------
const autostartFile = () => join(app.getPath('appData'), 'autostart', 'umbria-desktop.desktop')
const autostart = {
  get: () => (process.platform === 'linux' ? existsSync(autostartFile()) : app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin),
  set(v: boolean) {
    if (process.platform !== 'linux') return app.setLoginItemSettings({ openAtLogin: v, args: ['--hidden'] })
    if (!v) return rmSync(autostartFile(), { force: true })
    mkdirSync(join(app.getPath('appData'), 'autostart'), { recursive: true })
    const exec = process.env['APPIMAGE'] ?? process.execPath
    writeFileSync(autostartFile(), `[Desktop Entry]\nType=Application\nName=Umbria Desktop\nExec="${exec.replace(/(["\\`$])/g, '\\$1')}" --hidden\nX-GNOME-Autostart-enabled=true\n`)
  },
}

// ---------- tamaño ----------
/** En una pantalla con mucho sitio todo se ve diminuto: se agranda según el hueco real, que ya descuenta la escala del sistema. */
const autoZoom = () => { const w = win ? screen.getDisplayMatching(win.getBounds()).workAreaSize.width : 0; return w >= 3400 ? 1.6 : w >= 2400 ? 1.3 : w >= 1900 ? 1.1 : 1 }
const inner = new Set<Electron.WebContents>()
let zoomed = 0
function zoom(v?: number) {
  if (v !== undefined && Number.isFinite(v)) on?.backend.setPref('zoom', v ? Math.min(3, Math.max(0.5, v)) : 0)
  const set = Number(on?.backend.pref('zoom') ?? 0), now = set || autoZoom()
  if (win && !win.isDestroyed()) for (const wc of [win.webContents, ...inner]) wc.setZoomFactor(now)
  if (now !== zoomed) { zoomed = now; send('zoom', { now, set }) }
  return { now, set }
}

// ---------- ventana ----------
/** Una dirección de la web se abre dentro. `how` dice dónde: en esta pestaña, detrás o al otro lado. */
const inside = (url: string, how: 'here' | 'back' | 'aside' = 'here') => send('link', { url, how })
const follow = (url: string) => { if (isUmbria(url)) inside(url); else if (/^(https?|mailto):/.test(url)) shell.openExternal(url) }
function contextMenu(wc: Electron.WebContents) {
  wc.on('context-menu', (_, p) => {
    const items: Electron.MenuItemConstructorOptions[] = []
    const link = p.linkURL
    if (isUmbria(link)) items.push({ label: 'Abrir', click: () => inside(link) }, { label: 'Abrir en segundo plano', click: () => inside(link, 'back') }, { label: 'Abrir al otro lado', click: () => inside(link, 'aside') }, { type: 'separator' })
    if (p.misspelledWord) {
      for (const s of p.dictionarySuggestions.slice(0, 6)) items.push({ label: s, click: () => wc.replaceMisspelling(s) })
      if (!p.dictionarySuggestions.length) items.push({ label: 'Sin sugerencias', enabled: false })
      items.push({ label: 'Añadir al diccionario', click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: 'separator' })
    }
    if (p.isEditable) items.push({ role: 'cut', label: 'Cortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Pegar' }, { role: 'pasteAndMatchStyle', label: 'Pegar sin formato' })
    else if (p.selectionText) items.push({ role: 'copy', label: 'Copiar' })
    if (p.mediaType === 'image' && p.srcURL.startsWith('https:')) items.push({ label: 'Copiar imagen', click: () => wc.copyImageAt(p.x, p.y) }, { label: 'Guardar imagen…', click: () => wc.downloadURL(p.srcURL) })
    if (/^https?:/.test(link)) items.push({ label: 'Copiar enlace', click: () => clipboard.writeText(link) }, { label: 'Abrir en el navegador', click: () => shell.openExternal(link) })
    if (items.length) Menu.buildFromTemplate(items).popup()
  })
}
function createWindow(hidden = false) {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, show: false, title: 'Umbría Desktop', frame: MAC, backgroundColor: '#15141a', autoHideMenuBar: true,
    webPreferences: { preload: join(import.meta.dirname, '../preload/preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: true, spellcheck: true },
  })
  // Se espera a los datos para no enseñar un tema que no es, pero la ventana sale aunque el llavero no conteste.
  if (!hidden) win.once('ready-to-show', async () => { await Promise.race([booted, new Promise((r) => setTimeout(r, 1500))]); win?.show() })
  for (const e of ['focus', 'blur', 'show', 'hide', 'minimize', 'restore'] as const) win.on(e as 'focus', () => { if (on) on.backend.focused = watched() })
  for (const e of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen'] as const)
    win.on(e as 'maximize', () => send('windowState', windowState()))
  win.on('close', (e) => {
    if (quitting || updates.installing || !tray || on?.backend.pref('background') === false) return
    e.preventDefault()
    win!.hide()
    if (on && !on.backend.pref('toldTray')) {
      on.backend.setPref('toldTray', true)
      notify({ title: 'Umbría sigue abierta', body: 'Te avisará de los mensajes desde la bandeja. Puedes cambiarlo en Ajustes.', open: { kind: 'settings', title: 'Ajustes' } })
    }
  })
  win.on('closed', () => { win = null })
  contextMenu(win.webContents)
  win.webContents.setWindowOpenHandler(({ url }) => { follow(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://') && !(DEV && url.startsWith(DEV))) { e.preventDefault(); follow(url) } })
  win.webContents.on('dom-ready', () => zoom())
  win.webContents.on('zoom-changed', (_, d) => send('zoomStep', d === 'in' ? 1 : -1))
  // Al pasar la ventana a otra pantalla, el tamaño automático se ajusta a ella.
  win.on('moved', () => zoom())
  // Las páginas incrustadas solo pueden ser de Umbría y nunca tienen acceso al sistema.
  win.webContents.on('will-attach-webview', (e, prefs, params) => {
    delete prefs.preload
    prefs.nodeIntegration = false; prefs.contextIsolation = true; prefs.sandbox = true
    if (!on?.backend.user || params.partition !== PARTITION || !isUmbria(params.src)) e.preventDefault()
  })
  win.webContents.on('did-attach-webview', (_, wc) => {
    contextMenu(wc)
    inner.add(wc)
    wc.once('destroyed', () => inner.delete(wc))
    wc.on('dom-ready', () => wc.setZoomFactor(zoomed || 1))
    wc.on('zoom-changed', (_, d) => send('zoomStep', d === 'in' ? 1 : -1))
    // Los atajos de la aplicación siguen valiendo con el foco dentro de la página.
    wc.on('before-input-event', (e, i) => {
      if (i.type !== 'keyDown' || !(i.control || i.meta || i.alt || /^F\d+$/.test(i.key))) return
      const key = { key: i.key, ctrlKey: i.control, metaKey: i.meta, shiftKey: i.shift, altKey: i.alt }
      if (!webShortcut(key, on?.backend.pref('look')?.bindings)) return
      e.preventDefault()
      send('key', key)
    })
    wc.setWindowOpenHandler(({ url }) => { follow(url); return { action: 'deny' } })
    // Lo que tiene vista propia se abre en ella, salvo si ya se está a propósito en la versión web de algo que la tiene.
    const own = (url: string) => route(url).kind !== 'web'
    wc.on('will-navigate', (e, url) => { if (!isUmbria(url) || (own(url) && !own(wc.getURL()))) { e.preventDefault(); follow(url) } })
  })
  win.loadURL(DEV || 'app://umbria/index.html')
}
function createTray() {
  try {
    const img = nativeImage.createFromPath(MAC ? trayMac : trayIcon).resize({ width: WIN ? 16 : 22 })
    if (MAC) img.setTemplateImage(true)
    tray = new Tray(img)
    tray.setToolTip('Umbría')
    tray.on('click', show)
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Abrir Umbría', click: show }, { label: 'Comprobar novedades', click: () => { if (on?.backend.user) on.backend.refreshNews().catch(() => {}) } },
      { label: 'Bloquear', click: () => { lock() } }, { type: 'separator' }, { label: 'Salir', click: () => app.quit() },
    ]))
  } catch { tray = null } // sin bandeja, cerrar la ventana cierra la aplicación
}

// ---------- lo que puede pedir la interfaz ----------
/** Solo vale la carpeta que se ha elegido en el diálogo del sistema. */
let folder = ''
const need = () => { if (!on) throw new Error('La aplicación está bloqueada.'); return on }
const windowState = () => ({ maximized: !!win?.isMaximized(), fullscreen: !!win?.isFullScreen() })
function controlWindow(action: unknown) {
  if (!win || win.isDestroyed()) return
  if (action === 'minimize') win.minimize()
  if (action === 'toggle') {
    if (win.isFullScreen()) win.setFullScreen(false)
    else if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  }
  if (action === 'close') win.close()
  return windowState()
}
const SHELL: Record<string, (arg: any) => unknown> = {
  register: (data) => {
    const { backend } = need()
    if (backend.user) throw new Error('Cierra la sesión antes de crear otra cuenta.')
    return register(backend.net, data)
  },
  recover: (who) => requestReset(need().backend.net, String(who)),
  download: ({ path, name }) => {
    if (!need().backend.user) throw new Error('Vuelve a iniciar sesión.')
    return saveDownload(win!, PARTITION, String(path), String(name))
  },
  external: (u) => { if (/^(https?:\/\/|mailto:)/.test(u)) return shell.openExternal(u) },
  zoom: (v) => zoom(typeof v === 'number' ? v : undefined),
  theme: (t) => { if (['system', 'light', 'dark'].includes(t)) { nativeTheme.themeSource = t; return need().backend.setPref('theme', t) } },
  spell: (l) => { spell(l); return need().backend.setPref('spell', l) },
  spellLanguages: () => session.defaultSession.availableSpellCheckerLanguages,
  vault: () => ({ locked: !on, mode: vault.mode, fault }),
  unlock: async (pass) => { if (on) return true; if (!vault.unlock(String(pass))) return false; await unlock((await vault.open())!); return true },
  setPass: ({ old, pass }: { old?: string; pass: string | null }) => { need(); if (vault.mode === 'pass' && !vault.unlock(old ?? '')) throw new Error('La contraseña actual no es correcta.'); return vault.setPass(pass) },
  lock,
  // Se ha perdido la clave: lo cifrado no se puede leer, pero se aparta en vez de borrarlo.
  reset: () => {
    if (on || !fault) throw new Error('No permitido')
    for (const f of ['umbria.db', 'umbria.db-wal', 'umbria.db-shm', 'vault.json']) { const p = join(app.getPath('userData'), f); if (existsSync(p)) renameSync(p, `${p}.${Date.now()}.old`) }
    app.relaunch(); app.quit()
  },
  autostart: (v) => { if (typeof v === 'boolean') autostart.set(v); return autostart.get() },
  update: (a) => {
    if (!a) return updates.state
    need()
    if (a === 'check') return updates.check()
    if (a === 'download') return updates.download()
    if (a === 'install') return updates.install()
  },
  save: ({ name, data }) => saveEpub(win!, String(name), data),
  pdf: ({ name, html, page }) => savePdf(win!, String(name), String(html), page === 'A4' ? 'A4' : 'A5'),
  image: (url) => fetchImage(String(url)),
  sync: async (a) => {
    const { sync, backend } = need()
    if (!backend.user) throw new Error('Vuelve a iniciar sesión.')
    if (a?.do === 'folder') { const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory', 'createDirectory'], title: 'Carpeta que comparten tus equipos' }); return (folder = r.filePaths[0] ?? folder) }
    if (a?.do === 'on') { if (!folder) throw new Error('Elige antes la carpeta.'); return sync.enable(folder, String(a.pass), String(a.name)) }
    if (a?.do === 'off') return sync.disable()
    if (a?.do === 'now') await sync.run()
    return { ...sync.state, host: hostname() }
  },
  testAlert: () => notify({ title: 'Umbría', body: 'Así se verán los avisos.', open: { kind: 'home', title: 'Inicio' } }),
  about: () => ({ version: app.getVersion(), electron: process.versions.electron, tray: !!tray, platform: process.platform, issues: ISSUES, system: `${{ linux: 'Linux', darwin: 'macOS', win32: 'Windows' }[process.platform as 'linux'] ?? process.platform} ${process.platform === 'linux' ? release() : process.getSystemVersion()}${process.platform === 'linux' ? ` (${app.commandLine.getSwitchValue('ozone-platform') || 'x11'})` : ''}`,
    screen: (() => { const d = win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay(); return `${d.size.width}×${d.size.height} a ${Math.round(d.scaleFactor * 100)} %` })() }),
}

if (first) app.whenReady().then(async () => {
  Menu.setApplicationMenu(MAC ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null)
  // YouTube rechaza los reproductores que no dicen desde qué web se abren (error 153).
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube-nocookie.com/embed/*'] }, (d, cb) => cb({ requestHeaders: { ...d.requestHeaders, Referer: `${ORIGIN}/` } }))
  protocol.handle('app', (req) => {
    // La música pide sesión y <audio> no la lleva: se sirve desde aquí, también por tramos.
    const track = /^\/_audio\/(\d+)$/.exec(new URL(req.url).pathname), range = req.headers.get('range')
    if (track) return session.fromPartition(PARTITION).fetch(`${ORIGIN}/musica/api/pista/${track[1]}/audio`, { headers: range ? { Range: range } : {} })
    const file = normalize(join(UI, decodeURIComponent(new URL(req.url).pathname)))
    if (!file.startsWith(UI + sep)) return new Response('', { status: 403 })
    return net.fetch(pathToFileURL(file).href)
  })
  const ses = session.fromPartition(PARTITION)
  guardCookies(ses)
  transport = electronTransport(ses)
  for (const s of [session.defaultSession, ses])
    s.setPermissionRequestHandler((_, perm, cb) => cb(perm === 'fullscreen' || perm === 'clipboard-sanitized-write'))

  const own = (e: Electron.IpcMainInvokeEvent) => e.sender === win?.webContents && e.senderFrame === win.webContents.mainFrame
  // Los errores viajan como dato: Electron les añade un prefijo técnico si se lanzan.
  const guard = (fn: (...a: any[]) => any) => async (e: Electron.IpcMainInvokeEvent, ...a: any[]) => {
    if (!own(e)) return { error: 'No permitido' }
    await booted
    try { return { ok: await fn(...a) } } catch (x: any) { return { error: x?.message ?? String(x), status: x?.status } }
  }
  ipcMain.handle('call', guard(async (m: string, args: unknown[]) => {
    if (!(EXPOSED as readonly string[]).includes(m)) throw new Error(`Método desconocido: ${m}`)
    const { backend } = need()
    if (!backend.user && !['me', 'login', 'whoami', 'pref', 'games', 'drafts', 'pmCount'].includes(m)) throw new Error('Vuelve a iniciar sesión.')
    // Al arrancar sin cuenta no debe bastar una cookie residual para iniciar sesión.
    if (m === 'whoami' && !backend.user) return null
    if (m === 'me' && backend.lastSync) send('synced', backend.lastSync)
    const signal = backend.net.signal
    const result = await (backend as any)[m](...args)
    if (!['login', 'logout', 'whoami'].includes(m)) signal.throwIfAborted()
    return result
  }))
  ipcMain.handle('chat', guard((a: string, arg: any) => {
    const { live, backend } = need()
    if (!backend.user) throw new Error('Vuelve a iniciar sesión.')
    if (a === 'open') return live.open(arg)
    if (a === 'send') return live.send(arg.channel, arg.content)
    if (a === 'board') return live.board(arg)
    return live.leave()
  }))
  const invokeShell = guard((a: string, arg: any) => { if (!Object.hasOwn(SHELL, a)) throw new Error('No permitido'); return SHELL[a](arg) })
  // Los botones de la ventana también funcionan mientras se está abriendo el llavero.
  ipcMain.handle('shell', (e, a, arg) => a === 'window' && own(e) ? { ok: controlWindow(arg) } : invokeShell(e, a, arg))

  vault = new Vault(join(app.getPath('userData'), 'vault.json'))
  booted = vault.open().then((key) => key ? unlock(key) : undefined).catch(() => { fault = 'La clave guardada no abre los datos de este equipo. Si el llavero del sistema está bloqueado, desbloquéalo y vuelve a abrir la aplicación.' })
  createTray()
  createWindow(!!tray && process.argv.includes('--hidden'))
  screen.on('display-metrics-changed', () => zoom())
  powerMonitor.on('resume', () => on?.live.sock.wake())
  powerMonitor.on('lock-screen', () => { if (on?.backend.pref('lockWithScreen')) lock() })
})
app.on('second-instance', show)
app.on('activate', show)
app.on('before-quit', () => { quitting = true })
app.on('window-all-closed', () => { if (!MAC) app.quit() })
app.on('will-quit', () => { updates.stop(); on?.backend.stop(); on?.live.close() })
