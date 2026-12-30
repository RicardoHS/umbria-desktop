import { AREA_GET, AREAS } from './actions'
import { isQuiet } from './alerts'
import { Db, type EntryQuery, type SearchQuery } from './db'
import { flag, finished } from './scene-status'
import { errorText, musicError, sharedTracks } from './music'
import { parseScenes } from './html'
import { readMeta, stripMeta, writeMeta, type SceneMeta } from './meta'
import { Net, SessionEnded } from './net'
import { awake, due, MOVES, toTurns, type Snoozed, type Turn } from './turns'
import { veilMessage } from './rolls'
import { WikiIndex, type Passage } from './wiki-index'
import { checkEntrySize, cleanEntry, type Entry } from './wiki'
import { plain } from './html'
import { merge, type SyncItem } from './sync'
import type { Draft, Game, Overlap, PageData, Place, Req, Role, Scene, Sql, Transport } from './types'

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}
export type Emit = (event: string, payload?: any) => void
const INBOX = '/mensajeria/api/bandeja?carpeta=entrada&pagina=1'

/** GET que solo leen. Todo lo demás se rechaza: en esta web hay GET que borran datos. */
const SAFE_GET = [
  /^\/partidas\/api\/(get-[a-z-]+|escenas-enlace|buscar-partida|refresh-escenas|combates\/listado|tiradas-mensaje|personaje-jugadores)\b/,
  /^\/partidas\/api\/escena\/(get-permisos\/\d+|\d+\/destinatarios)$/, /^\/partidas\/api\/(nuevo|editar)-mensaje\/\d+$/,
  /^\/personajes\/api\/personaje\/\d+/, /^\/api\/fichas\/modelo\/(lectura|get)\//, /^\/personajes\/biblioteca\/api\/listado/,
  /^\/foro\/api\/(categorias|novedades|actividad|tema\/\d+)/, /^\/mensajeria\/api\/bandeja/, /^\/mensajeria\/api\/conversacion\/\d+$/,
  /^\/usuarios\/(buscar-usuarios\/|api\/notificaciones$)/, /^\/tableros3\/get-tableros-partida\/\d+$/, /^\/autorol\/api\/historias/,
  /^\/cuenta\/get-config/, /^\/incidencias\/api\/pendientes$/, /^\/chats\/api\/usuario\//, /^\/combates\/get-combate\/\d+/, /^\/mazos\/api\/partida\/\d+$/,
  ...AREA_GET,
]

export interface IndexProgress { game: number; done: number; total: number; failed: number }

/** Un mensaje escrito que espera su hora o que vuelva la conexión. */
export interface Queued { id: number; title: string; at: number; state: 'wait' | 'sending' | 'error'; error: string; args: SendArgs }
export interface SendArgs {
  game: number; scene: number; msg?: number; html: string; notes?: string; footnotes?: string
  from: number; to: number[]; tags?: any[]; boards?: number[]; polls?: any[]; rolling?: boolean; draft?: string
  /** El mensaje ya existe en la web solo porque se tiraron dados antes de enviarlo. */
  provisional?: boolean
  /** Guardarlo oculto, a la espera de publicar la cadena. */
  chain?: boolean
  /** Mensajes de la cadena que conocía quien escribe. Sin cadena propia, evita publicar la de otra ventana. */
  seen?: number
  /** Cuándo se empezó a escribir, firmado por la web. */
  start?: string
  place?: Place
}

/** Ajustes del equipo, comunes a todas las cuentas. */
const GLOBAL_PREFS = new Set(['theme', 'size', 'spell', 'updates', 'background', 'lockWithScreen', 'toldTray', 'media', 'look', 'zoom'])

export class Backend {
  readonly db: Db
  user: { id: number; name: string } | null
  private stopped = false
  private timer: any
  private bg: Promise<unknown> = Promise.resolve()
  private inflight = new Map<string, Promise<any>>()
  /** Con el aviso en tiempo real conectado apenas hace falta preguntar. */
  live = false
  focused = true
  get interval() { return this.live ? (this.focused ? 300_000 : 900_000) : this.focused ? 60_000 : 300_000 }
  private pmAt = 0
  lastSync = 0

  readonly net: Net
  private closing?: Promise<void>
  constructor(sql: Sql, transport: Transport, private emit: Emit, private clearCookies?: () => Promise<void>) {
    this.net = new Net(transport)
    this.db = new Db(sql)
    this.user = this.db.kv('user')?.v ?? null
    // Las versiones anteriores podían borrar owner al vaciar la caché.
    const owner = this.db.kv('owner')?.v
    if (owner && this.user?.id !== owner) {
      this.user = null
      this.db.clearCache('logout')
    } else if (this.user && !owner) this.db.setKv('owner', this.user.id)
    // La antigua clave global no tiene un propietario verificable.
    this.db.delKv('pref:ai')
  }

  // ---------- red ----------
  private async raw(r: Req) {
    if (this.stopped || this.closing) throw new SessionEnded()
    const signal = this.net.signal
    const res = await this.net.send(r)
    signal.throwIfAborted()
    if (res.status === 401 && this.user) {
      await this.endSession(false)
      throw new ApiError('La sesión ha caducado. Vuelve a entrar.', 401)
    }
    return res
  }
  private async json<T = any>(r: Req): Promise<T> {
    const signal = this.net.signal, res = await this.raw(r)
    signal.throwIfAborted()
    let data: any
    try { data = JSON.parse(res.body) } catch { /* HTML de error o de sesión caducada */ }
    const problem = musicError(r.path, data, res.status)
    if (problem) throw new ApiError(problem, res.status)
    if (res.status >= 400) throw new ApiError(errorText(data, `El servidor ha respondido con un error (${res.status}).`), res.status)
    if (data === undefined) throw new ApiError('La web ha devuelto una respuesta inesperada.', res.status)
    return data
  }
  /** Una sola petición simultánea por clave. */
  private once<T>(key: string, fn: () => Promise<T>): Promise<T> {
    let p = this.inflight.get(key)
    if (!p) this.inflight.set(key, (p = fn().finally(() => { if (this.inflight.get(key) === p) this.inflight.delete(key) })))
    return p
  }
  private later<T>(fn: () => Promise<T>): Promise<T | undefined> {
    const signal = this.net.signal
    const run = this.bg.then(async () => {
      if (this.stopped || signal.aborted) return
      return fn()
    })
    this.bg = run.catch(() => {})
    return run
  }

  // ---------- sesión ----------
  async login(username: string, password: string) {
    if (this.closing) await this.closing
    const signal = this.net.signal
    await this.raw({ path: '/usuarios/alta' }) // deja la cookie CSRF
    signal.throwIfAborted()
    const r = await this.json({ method: 'POST', path: '/usuarios/login', form: [['username', username], ['password', password]] })
    signal.throwIfAborted()
    if (r.mensaje !== 'OK') throw new ApiError(r.mensaje || 'No se ha podido iniciar sesión.', 200)
    return this.whoami(username)
  }
  async whoami(name?: string) {
    if (this.closing) await this.closing
    const signal = this.net.signal, res = await this.raw({ path: '/' })
    signal.throwIfAborted()
    const id = Number(/NATILLA\.usuarioId\s*=\s*(\d+)/.exec(res.body)?.[1] ?? 0)
    if (res.status >= 400) throw new ApiError('La web no responde.', res.status)
    const previous = this.db.kv('owner')?.v
    if (!id) {
      if (previous || this.user) await this.endSession(false)
      return null
    }
    if (previous !== id) {
      this.invalidate()
      if (previous) this.db.clearCache('logout')
    }
    this.user = { id, name: name || (previous === id ? this.user?.name : '') || '' }
    this.db.tx(() => {
      this.db.setKv('owner', id)
      this.db.setKv('user', this.user)
    })
    this.emit('session', this.user)
    this.refreshNews().catch(this.late)
    return this.user
  }
  /** La última sesión conocida, sin esperar a la red. */
  me() { return this.user }
  private invalidate() {
    this.net.cancel()
    this.inflight.clear()
    this.bg = Promise.resolve()
    this.opened.clear()
    this.indexes.clear(); this.tried.clear()
    this.pmAt = 0
    this.turnsAt = 0
    clearTimeout(this.outTimer)
    this.lastSync = 0
  }
  private endSession(remote: boolean) {
    if (this.closing) return this.closing
    this.invalidate()
    this.user = null
    this.db.clearCache('logout')
    // El borrado local se hace incluso si el servidor no contesta. Un nuevo acceso espera a la limpieza.
    this.closing = (async () => {
      try {
        if (remote) await this.net.send({ path: '/usuarios/cerrar' }).catch(() => {})
      } finally {
        await this.clearCookies?.()
      }
    })().finally(() => { this.closing = undefined })
    this.emit('session', null)
    return this.closing
  }
  logout() { return this.endSession(true) }

  // ---------- lectura con caché ----------
  /** Fallo al refrescar por detrás: solo es «sin conexión» si no ha contestado el servidor. */
  /** Avisa a quien mira esa partida y, con `scenes`, a quien mira escenas de todas. */
  private scenesChanged(game: number) { this.emit(`scenes:${game}`); this.emit('scenes') }
  private late = (e: Error) => { if (!(e instanceof ApiError || e instanceof SessionEnded)) this.emit('offline', e.message) }
  private cacheRead(path: string, data: any, notify: boolean) {
    if (!this.db.setKv(`get:${path}`, data)) return
    if (path === INBOX) this.emit('pm', data)
    if (notify) this.emit(`kv:${path}`, data)
  }
  /** Devuelve lo guardado al instante y refresca detrás; avisa con `kv:<ruta>` si cambia. */
  async cached(path: string, maxAge = 15_000, bg = false): Promise<{ data: any; ts: number }> {
    this.assertSafe(path)
    let hit = this.db.kv(`get:${path}`)
    if (hit && musicError(path, hit.v, 200)) { this.db.delKv(`get:${path}`); hit = undefined }
    const load = () => this.once(path, async () => {
      const signal = this.net.signal, data = await this.json({ path, bg: bg || !!hit })
      signal.throwIfAborted()
      this.cacheRead(path, data, true)
      return { data, ts: Date.now() }
    })
    if (!hit) return load()
    if (Date.now() - hit.ts > maxAge) load().catch(this.late)
    return { data: hit.v, ts: hit.ts }
  }
  async fresh(path: string, bg = false) {
    this.assertSafe(path)
    const signal = this.net.signal, data = await this.json({ path, bg })
    signal.throwIfAborted()
    this.cacheRead(path, data, false)
    return data
  }
  private assertSafe(path: string) {
    if (!SAFE_GET.some((r) => r.test(path))) throw new Error(`Ruta no permitida: ${path}`)
  }

  /** Ejecuta una acción de la lista cerrada de `actions/`. */
  async act(name: string, ...args: unknown[]) {
    const [area, key] = name.split('.'), list = Object.hasOwn(AREAS, area) ? AREAS[area].actions : {}
    if (!Object.hasOwn(list, key)) throw new Error(`Acción desconocida: ${name}`)
    const res = await this.raw(list[key](...args))
    let data: any = res.body
    try { data = JSON.parse(res.body) } catch { /* algunas acciones responden HTML o nada */ }
    if (res.status >= 400 || data?.error || data?.success === false || data?.ok === false) {
      // Los formularios de Django devuelven la página entera con el motivo dentro.
      const e = typeof data === 'string' ? /role="alert"[^>]*>([^<]+)</.exec(data)?.[1]?.trim() : data?.error
      throw new ApiError(errorText(typeof data === 'string' ? { error: e } : data, `El servidor no ha aceptado el cambio (${res.status}).`), res.status)
    }
    return data
  }
  /** Página HTML de la web, para vistas que no tienen API. Misma lista cerrada de rutas y misma caché. */
  async html(path: string, maxAge = 300_000): Promise<string> {
    this.assertSafe(path)
    const signal = this.net.signal, hit = this.db.kv(`html:${path}`)
    if (hit && Date.now() - hit.ts < maxAge) return hit.v
    try {
      const res = await this.raw({ path })
      signal.throwIfAborted()
      if (res.status >= 400) throw new ApiError(`La web ha respondido con un error (${res.status}).`, res.status)
      this.db.setKv(`html:${path}`, res.body)
      return res.body
    } catch (e) { if (hit && !signal.aborted) return hit.v; throw e }
  }

  // ---------- novedades ----------
  games(): Game[] { return this.db.kv<Game[]>('games')?.v ?? [] }

  pmCount(missing = 0): number { return this.db.kv(`get:${INBOX}`)?.v?.contadores?.sin_leer?.entrada ?? missing }

  refreshNews = (bg = false, pms = !bg) => this.once('news', async () => {
    const signal = this.net.signal, turn = this.turn, d = await this.json({ path: '/partidas/api/get-novedades?panel=1', bg })
    signal.throwIfAborted()
    const before = new Map(this.games().flatMap((g) => g.news.map((n) => [n.id, n.cantidad] as const)))
    const games: Game[] = []
    for (const [group, role] of [['director', 'director'], ['jugador', 'jugador'], ['vip', 'vip'], ['pausa', 'jugador']] as [string, Role][])
      for (const p of [...(d[group]?.con_novedades ?? []), ...(d[group]?.sin_novedades ?? [])]) {
        if (games.some((g) => g.id === p.id)) continue
        const news = (p.novedades ?? []).map((n: any) => ({ id: Number(/(\d+)\/?$/.exec(n.url)?.[1]), title: n.titulo, cantidad: n.cantidad, fecha: n.ultimo_movimiento, own: n.mensajes_direccion }))
          .map((n: any) => ((this.opened.get(n.id) ?? 0) > turn ? { ...n, cantidad: before.get(n.id) ?? 0 } : n)).filter((n: any) => n.cantidad > 0)
        const g: Game = { id: p.id, title: p.titulo, image: p.url_imagen, role: (p.rol as Role) || role, state: p.estado, paused: group === 'pausa', last: p.ultimo_movimiento, unread: news.reduce((a: number, n: any) => a + n.cantidad, 0), news }
        games.push(g)
        this.db.setKv(`game:${g.id}`, { title: g.title })
      }
    const first = !this.db.kv('games')
    if (this.db.setKv('games', games)) this.emit('games', games)
    // El contador puede bajar y subir sin que haya nada nuevo (al copiar en segundo plano o marcar como no leído): manda la fecha.
    const told: Record<number, string> = this.db.kv('told')?.v ?? {}
    const arrived = games.flatMap((g) => g.news.filter((n) => n.cantidad > (before.get(n.id) ?? 0) && n.fecha > (told[n.id] ?? '')).map((n) => ({ game: g, news: n })))
    for (const g of games) for (const n of g.news) if (n.fecha > (told[n.id] ?? '')) told[n.id] = n.fecha
    this.db.setKv('told', told)
    if (!first && arrived.length) this.emit('arrived', arrived.map(({ game, news }) => ({ game: game.id, gameTitle: game.title, scene: news.id, title: news.title, n: news.cantidad - (before.get(news.id) ?? 0) })))
    // Solo se adelanta la copia de lo que se está siguiendo; el resto se baja al abrirlo.
    const follows = (id: number) => (this.db.sql.get('select max(ts) t from pages where scene=?', id)?.t ?? 0) > Date.now() - 14 * 86_400_000
    if (this.net.calm) for (const { game, news } of arrived.filter((a) => follows(a.news.id)).slice(0, 5)) this.later(() => this.syncScene(news.id, game.id)).catch(() => {})
    const due = pms || Date.now() - this.pmAt > 600_000
    if (due) {
      const pm = await this.json({ path: INBOX, bg }).catch((e) => {
        if (signal.aborted) throw e
        return null
      })
      signal.throwIfAborted()
      if (pm) {
        this.pmAt = Date.now()
        this.cacheRead(INBOX, pm, true)
      }
    }
    this.lastSync = Date.now()
    this.emit('synced', this.lastSync)
    return games
  })

  // ---------- escenas ----------
  async scenes(game: number, force = false, bg = false): Promise<Scene[]> {
    const local = this.db.scenes(game)
    const load = () => this.once(`scenes:${game}`, async () => {
      const signal = this.net.signal
      const res = await this.raw({ path: `/partidas/api/refresh-escenas/${game}`, bg: bg || (!force && !!local.length) })
      signal.throwIfAborted()
      if (res.status >= 400) throw new ApiError('No se han podido cargar las escenas.', res.status)
      const list = parseScenes(res.body, game)
      // Si la web cambia su HTML, es mejor conservar la caché que vaciarla.
      if (!list.length && res.body.trim() && local.length) return local
      // El listado HTML y get-escenas omiten los cierres. El selector de enlaces de dirección
      // los incluye y no cambia la lectura. Conserva solo las escenas del listado visible.
      if (list.length && this.games().some(g => g.id === game && g.role === 'director')) {
        const links = await this.json({ path: `/partidas/api/escenas-enlace/${game}`, bg: bg || (!force && !!local.length) }).catch(() => null)
        signal.throwIfAborted()
        if (Array.isArray(links?.escenas)) {
          const states = new Map<number, boolean | undefined>(links.escenas.map((s: any) => [Number(s?.id), finished(s)]))
          for (const s of list) s.finished = states.get(s.id) ?? s.finished
        }
      }
      if (this.db.putScenes(game, list)) this.scenesChanged(game)
      this.db.setKv(`scenesAt:${game}`, Date.now())
      return this.db.scenes(game)
    })
    if (force || !local.length) return load()
    // Cambian poco: abrir y cerrar pestañas no debe repetir la petición.
    const at = this.db.kv(`scenesAt:${game}`)?.v ?? 0, moved = this.games().find((g) => g.id === game)?.news.some((n) => !local.some((s) => s.id === n.id))
    if (moved || Date.now() - at > 120_000) {
      if (bg) return load()
      load().catch(this.late)
    }
    return local
  }
  private async sceneForm(id: number) {
    const f = await this.json({ path: `/partidas/api/escena/get-permisos/${id}` })
    if (!f.id_escena) throw new ApiError('No tienes permiso para editar esta escena.', 403)
    return f
  }
  async sceneEdit(id: number) {
    const f = await this.sceneForm(id)
    const value = finished(f), scene = this.db.sceneById(id)
    if (scene && value !== undefined && value !== scene.finished) {
      this.db.setFinished(id, value)
      this.scenesChanged(scene.game)
    }
    return { ...f, texto_escena: stripMeta(f.texto_escena), meta: readMeta(f.texto_escena) }
  }
  /** Parte siempre de los datos actuales del servidor, para no pisar permisos que no se han tocado. */
  async saveScene(game: number, id: number, change: Record<string, any>, meta?: SceneMeta): Promise<number> {
    const signal = this.net.signal
    const base = id ? await this.sceneForm(id) : {
      titulo_escena: '', texto_escena: '', tipo_escena: 'J', posicion: this.db.scenes(game).at(-1)?.id ?? 0, publica: '0', acepta_vips: '1',
      escritura_vips: '0', escritura_publica: '0', adultos: '0', finalizada: '0', pueden_leer: [], pueden_escribir: [], destinatarios_defecto: [], visibles: [],
    }
    signal.throwIfAborted()
    const text = change.texto_escena ?? base.texto_escena
    const data = { ...base, ...change, texto_escena: writeMeta(text, meta ?? readMeta(base.texto_escena)), id_partida: game, id_escena: id }
    const form: [string, string | number][] = []
    for (const [k, v] of Object.entries(data)) {
      if (Array.isArray(v)) v.forEach((x) => form.push([k, x]))
      else form.push([k, typeof v === 'boolean' ? (v ? 1 : 0) : (v as any)])
    }
    const r = await this.json({ method: 'POST', path: '/partidas/api/escena/set-permisos', form })
    signal.throwIfAborted()
    if (!r.success) throw new ApiError('No se ha podido guardar la escena.', 200)
    await this.scenes(game, true)
    const savedId = Number(/(\d+)\/?$/.exec(r.url_escena)?.[1] ?? id)
    const closed = flag(change.finalizada)
    if (closed !== undefined && savedId) {
      this.db.setFinished(savedId, closed)
      this.scenesChanged(game)
      this.emit(`scene:${savedId}`)
    }
    return savedId
  }
  moveScene(game: number, id: number, after: number) { return this.saveScene(game, id, { posicion: after }) }
  async deleteScene(game: number, id: number) {
    const signal = this.net.signal, r = await this.raw({ path: `/partidas/borrar-escena/${id}` })
    signal.throwIfAborted()
    if (r.status >= 400) throw new ApiError('No se ha podido borrar la escena.', r.status)
    return this.scenes(game, true)
  }

  // ---------- mensajes ----------
  private pageData(scene: number, page: number, target = 0): PageData | null {
    const s = this.db.pageInfo(scene)
    const ts = this.db.sql.get('select ts from pages where scene=? and page=?', scene, page)?.ts
    if (!s?.info || ts === undefined) return null
    const i = JSON.parse(s.info)
    return {
      scene, game: s.game, perPage: Number(i.per_page) || undefined, title: s.title, gameTitle: i.partida.title, page, pages: s.pages, total: s.total, target, cached: true, ts,
      canWrite: flag(i.permissions?.nuevo_mensaje) ?? false, canManage: flag(i.permissions?.gestionar_mensajes) ?? false, finished: finished(i), chain: Number(i.cadena) || 0,
      messages: this.db.pageMessages(scene, page),
    }
  }
  private async fetchPage(scene: number, page?: number, message?: number, bg = false) {
    const q = message ? `?message_id=${message}` : page ? `?pg=${page}` : ''
    const signal = this.net.signal, d = await this.json({ path: `/partidas/api/escena/${scene}/mensajes${q}`, bg })
    signal.throwIfAborted()
    // Con message_id el servidor puede devolver page=0 cuando solo hay una página.
    const p = Math.max(1, Math.round(Number(d.meta.page)) || 1)
    const r = this.db.putPage(scene, d.meta.partida.id, p, d.meta, d.messages)
    if (r.changed) this.emit(`chronology:${d.meta.partida.id}`)
    if (r.closureChanged) this.scenesChanged(d.meta.partida.id)
    if (r.closureChanged || r.permissionsChanged) this.emit(`sceneStatus:${scene}`, { finished: finished(d.meta), canWrite: flag(d.meta.permissions?.nuevo_mensaje) ?? false })
    return { ...r, page: p, meta: d.meta, messages: d.messages.map(veilMessage) }
  }
  cachedPage(scene: number, page?: number, message?: number): PageData | null {
    if (message) page = this.db.sql.get('select page from messages where id=? and scene=?', message, scene)?.page
    return this.pageData(scene, page || Math.max(1, this.db.pageInfo(scene)?.pages ?? 1), message)
  }
  /** En qué escena está un mensaje del que solo se sabe el número. */
  async locate(message: number): Promise<{ scene: number; game: number; title: string }> {
    const m = this.db.sql.get('select m.scene, m.game, s.title from messages m left join scenes s on s.id=m.scene where m.id=?', message)
    if (m) return { scene: m.scene, game: m.game, title: m.title ?? '' }
    const signal = this.net.signal, r = await this.raw({ path: `/partidas/mensaje/${Math.trunc(Number(message))}` })
    signal.throwIfAborted()
    const scene = Number(/\/partidas\/escena\/(\d+)/.exec(r.headers['x-final-url'] ?? '')?.[1] ?? 0)
    if (!scene) throw new ApiError('Ese mensaje no existe o no puedes verlo.', 404)
    const s = this.db.sceneById(scene)
    return { scene, game: s?.game ?? 0, title: s?.title ?? '' }
  }
  /** Lectura real del usuario: el servidor marca la escena como leída. */
  async openPage(scene: number, page?: number, message?: number): Promise<PageData> {
    // Si la copia en segundo plano ya había pasado por aquí, el servidor cree leído lo que el usuario aún no ha visto.
    const mark = this.db.sql.get('select message from marks where scene=?', scene)?.message ?? Infinity
    this.db.sql.run('delete from marks where scene=?', scene)
    this.opened.set(scene, ++this.turn)
    const signal = this.net.signal, r = await this.fetchPage(scene, page, message)
    signal.throwIfAborted()
    this.opened.set(scene, ++this.turn)
    const fresh = new Set(r.messages.filter((m: any) => !m.leido || m.id >= mark).map((m: any) => m.id))
    this.seen(scene, r.page >= r.meta.pages ? Infinity : fresh.size)
    const d = this.pageData(scene, r.page, Number(r.meta.target_message) || 0)!
    return { ...d, messages: d.messages.map((m) => ({ ...m, leido: !fresh.has(m.id) })), cached: false }
  }
  /** Turno en que el usuario abrió cada escena: lo que se pidió antes de abrirla no puede deshacer su lectura. */
  private opened = new Map<number, number>()
  private turn = 0
  /** Descuenta lo leído sin preguntar al servidor; solo se comprueba si no cuadra. Llegar al final es haberlo leído todo. */
  private seen(scene: number, read: number) {
    const games = this.games(), g = games.find((x) => x.news.some((n) => n.id === scene)), n = g?.news.find((x) => x.id === scene)
    if (!g || !n) return
    const left = n.cantidad - read
    if (left > 0 && read) this.later(() => this.refreshNews(true)).catch(() => {})
    if (left > 0) n.cantidad = left; else g.news = g.news.filter((x) => x !== n)
    g.unread = g.news.reduce((a, x) => a + x.cantidad, 0)
    this.db.setKv('games', games); this.emit('games', games)
  }
  /**
   * Copia en segundo plano. Pedir mensajes los marca como leídos en el servidor,
   * así que se anota el primero sin leer y se restaura la marca al terminar.
   */
  syncScene = (scene: number, _game?: number, full = false, before = 0) => this.once(`sync:${scene}`, async () => {
    const signal = this.net.signal, known = this.db.pageInfo(scene)
    const turn = this.opened.get(scene)
    let firstUnread = 0
    const note = (msgs: any[]) => {
      signal.throwIfAborted()
      if (this.opened.get(scene) !== turn) return this.seen(scene, msgs.filter((x) => !x.leido).length)
      const m = msgs.find((x) => !x.leido)
      if (m && (!firstUnread || m.id < firstUnread)) {
        firstUnread = m.id
        this.db.sql.run('insert into marks values(?,?) on conflict do update set message=excluded.message', scene, m.id)
      }
    }
    let changed = false
    try {
      // La primera petición va sin página: trae la que contiene lo no leído.
      const first = await this.fetchPage(scene, undefined, undefined, true)
      note(first.messages)
      changed = first.changed
      const done = new Set([first.page])
      const get = async (p: number) => {
        signal.throwIfAborted()
        if (p < 1 || done.has(p)) return true
        const r = await this.fetchPage(scene, p, undefined, true)
        done.add(p); note(r.messages); changed ||= r.changed
        return r.onlyAppended
      }
      const last = first.meta.pages
      // Tras lo primero sin leer está todo sin copiar; si no hay nada pendiente basta con las páginas nuevas.
      const from = firstUnread ? first.page + 1 : Math.max(first.page + 1, Math.min(known?.pages || last, last))
      for (let p = from; p <= last; p++) await get(p)
      // Si algo se movió o se borró, hay que retroceder hasta encontrar una página intacta.
      if (!first.onlyAppended || (known?.total ?? 0) > first.meta.messages)
        for (let p = last; p >= 1; p--) if ((await get(p)) && p < first.page) break
      if (full) {
        const pages = this.db.cachedPages(scene)
        for (let p = last; p >= 1; p--) if (!pages.has(p) || pages.get(p)! < before) await get(p)
      }
    } finally {
      if (!signal.aborted) await this.restoreMark(scene).catch(() => {})
    }
    signal.throwIfAborted()
    if (changed) this.emit(`scene:${scene}`)
    return changed
  })
  private async restoreMark(scene: number) {
    const m = this.db.sql.get('select message from marks where scene=?', scene)
    if (!m) return // o no había nada sin leer, o el usuario la ha abierto mientras tanto
    const signal = this.net.signal, turn = this.opened.get(scene), r = await this.raw({ path: `/partidas/set-marcador/${m.message}`, bg: true })
    signal.throwIfAborted()
    if (r.status < 400) this.db.sql.run('delete from marks where scene=?', scene)
    // La abrió mientras se restauraba la marca: se vuelve a dejar como leída.
    if (this.opened.get(scene) !== turn) await this.fetchPage(scene, undefined, undefined, true)
  }
  async markUnread(scene: number, message: number) {
    const signal = this.net.signal, r = await this.raw({ path: `/partidas/set-marcador/${message}` })
    signal.throwIfAborted()
    if (r.status >= 400) throw new ApiError('No se ha podido poner el marcador.', r.status)
    return this.refreshNews()
  }
  private indexes = new Map<number, { progress: IndexProgress; failed: number[] }>()
  indexStatus() { return Array.from(this.indexes.values(), (x) => ({ ...x.progress })) }

  /** Último intento automático de cada escena y la novedad que había: cambiar de pestaña no debe repetir lo que falla, pero algo nuevo sí se pide. */
  private tried = new Map<number, { at: number; news: string }>()
  /** Un trabajo por partida. Solo se vuelven a pedir las escenas fallidas al reintentar. */
  indexGame(game: number, retry = false, automatic = false) {
    return this.once(`index:${game}`, async () => {
      const current = this.indexes.get(game)
      if (current && current.progress.done < current.progress.total) return current.progress.total
      const signal = this.net.signal
      let ids: number[], complete = 0
      const failed: number[] = [], latest = new Map((this.games().find(g => g.id === game)?.news ?? []).map(n => [n.id, n.fecha]))
      const before = automatic ? Date.now() - 7 * 86_400_000 : Infinity
      if (automatic) {
        const list = await this.scenes(game, false, true)
        signal.throwIfAborted()
        // Lo nuevo ya lo anuncian las novedades. La revisión semanal recoge lo que no avisa: textos corregidos o borrados.
        const missing = new Set(this.db.missingScenes(game, before))
        // Las copias anteriores guardaban false aunque la web no hubiera indicado el estado.
        for (const row of this.db.sql.all("select id from scenes where game=? and json_extract(info,'$.recheckStatus')=1", game)) missing.add(row.id)
        for (const [id, fecha] of latest) {
          const ts = this.db.sql.get('select max(ts) ts from messages where scene=?', id)?.ts ?? 0
          if (Date.parse(fecha) > ts) missing.add(id)
        }
        const wait = (id: number) => { const t = this.tried.get(id); return !!t && t.news === (latest.get(id) ?? '') && Date.now() - t.at < 3_600_000 }
        ids = list.filter(s => missing.has(s.id) && !wait(s.id)).map(s => s.id)
        // Lo aplazado que sigue incompleto se enseña como fallo, para que se vea y se pueda reintentar a mano.
        const gaps = new Set(this.db.missingScenes(game))
        for (const id of current?.failed ?? []) if (missing.has(id)) gaps.add(id)
        failed.push(...list.filter(s => gaps.has(s.id) && wait(s.id)).map(s => s.id))
        complete = list.length - ids.length
      } else if (retry && current) {
        ids = current.failed
        // Se reintenta solo el subconjunto fallido. El indicador sigue midiendo la partida completa.
        complete = current.progress.total - ids.length
      } else ids = (await this.scenes(game, true, true)).map((s) => s.id)
      signal.throwIfAborted()
      const progress = { game, done: complete, total: ids.length + complete, failed: failed.length }
      this.indexes.set(game, { progress, failed })
      this.emit('indexing', { ...progress })
      for (const id of ids) this.later(async () => {
        if (this.indexes.get(game)?.progress !== progress) return
        try {
          await this.syncScene(id, game, true, before)
        } catch { failed.push(id) }
        if (signal.aborted || this.indexes.get(game)?.progress !== progress) return
        this.tried.set(id, { at: Date.now(), news: latest.get(id) ?? '' })
        progress.done++
        progress.failed = failed.length
        this.emit('indexing', { ...progress })
      }).catch(this.late)
      return progress.total
    })
  }

  /** Sin conexión se da lo último que se supo de la escena, para poder dejar el mensaje en cola con sus destinatarios. */
  async composeInfo(scene: number, msg?: number) {
    const k = `compose:${scene}`, signal = this.net.signal
    try {
      const d = await this.json({ path: msg ? `/partidas/api/editar-mensaje/${msg}` : `/partidas/api/nuevo-mensaje/${scene}` })
      signal.throwIfAborted()
      if (!msg) this.db.setKv(k, { ...d, mensaje: undefined, encuestas: [] })
      return d
    } catch (e) {
      const old = !msg && !(e instanceof ApiError) && !signal.aborted && this.db.kv(k)
      if (old) return { ...old.v, inicio: undefined, escribiendo: [], offline: true }
      throw e
    }
  }
  async send(a: SendArgs): Promise<number> {
    const r = await this.post(a)
    if (typeof r !== 'number') throw new ApiError('Alguien ha publicado mientras escribías. El borrador se conserva.', 409)
    return r
  }
  /** Envía un mensaje. Si otra persona ha publicado entretanto no lo envía: devuelve qué, para elegir dónde va. */
  async post(a: SendArgs): Promise<number | Overlap> {
    const fresh = !a.msg || !!a.provisional
    // Un mensaje normal de dirección publica la cadena que hubiera abierta, también la empezada en la web.
    if (fresh && !a.rolling && !a.chain && !a.seen && this.games().some((g) => g.id === a.game && g.role === 'director')) {
      const n = Number((await this.json({ path: `/partidas/api/nuevo-mensaje/${a.scene}` })).cadena?.mensajes) || 0
      if (n) throw new ApiError(`Esta escena tiene una cadena sin publicar con ${n === 1 ? 'un mensaje oculto' : `${n} mensajes ocultos`}. Decide si este se añade a ella o la cierra.`, 409)
    }
    const body: any = {
      tirando: !!a.rolling, editando: !fresh, id_partida: a.game, escena: a.scene, texto: a.html, footnotes: a.footnotes ?? '',
      destinatarios: a.to, etiquetas: a.tags ?? [], tableros: a.boards ?? [], tableros_manual: [], encuestas: a.polls ?? [],
    }
    if (a.from) body.personaje = a.from // Dirección es 0 en la lista, pero el servidor exige omitirlo.
    if (a.notes) body.observaciones = a.notes
    if (a.msg) body.id_mensaje = a.msg
    if (fresh && a.chain && !a.rolling) body.encadenar = true
    if (fresh && a.start && !a.rolling) body.inicio = a.start
    if (fresh && a.place) body.colocar = a.place
    const signal = this.net.signal, res = await this.raw({ method: 'POST', path: '/partidas/api/mensaje', json: body })
    signal.throwIfAborted()
    const overlap = this.overlap(res)
    if (overlap) return overlap
    const id = Number(res.headers['message_id'])
    if (res.status >= 400 || !id) throw new ApiError(`No se ha podido guardar el mensaje (${res.status}). El borrador se conserva.`, res.status)
    // El borrador solo desaparece cuando el servidor ha confirmado el envío.
    if (!a.rolling) {
      if (a.draft) this.dropDraft(a.draft)
      await this.openPage(a.scene, undefined, id).catch(() => {})
      if (!signal.aborted) this.emit(`scene:${a.scene}`)
    }
    return id
  }
  private overlap(r: { status: number; body: string }): Overlap | undefined {
    if (r.status !== 409) return
    try { const c = JSON.parse(r.body).conflicto; return Array.isArray(c?.publicados) && c.publicados.length ? c : undefined } catch { /* no es un conflicto conocido */ }
  }
  /** Publica o borra los mensajes ocultos de la cadena. */
  async endChain(scene: number, how: 'publicar' | 'descartar', place?: Place): Promise<Overlap | void> {
    const signal = this.net.signal, res = await this.raw({ method: 'POST', path: `/partidas/api/cadena/${scene}/${how === 'descartar' ? how : 'publicar'}`, json: place ? { colocar: place } : {} })
    signal.throwIfAborted()
    const overlap = this.overlap(res)
    if (overlap) return overlap
    if (res.status >= 400) throw new ApiError('No se ha podido completar la operación. Los mensajes siguen ocultos.', res.status)
    // La cadena puede ocupar varias páginas y solo se vuelve a pedir la última.
    if (how === 'descartar') this.db.sql.run("delete from messages where scene=? and json_extract(json,'$.oculto')='cadena'", scene)
    else this.db.sql.run("update messages set json=json_set(json,'$.oculto',null) where scene=? and json_extract(json,'$.oculto')='cadena'", scene)
    await this.openPage(scene).catch(() => {})
    if (!signal.aborted) this.emit(`scene:${scene}`)
  }
  /** Dice a los demás que se está escribiendo, o que ya no. Caduca sola en la web, así que perder un aviso no importa. */
  async writing(scene: number, now: { start: string; from: number; to: number[] } | null) {
    await this.raw({ method: 'POST', path: `/partidas/api/escribiendo/${scene}`, json: now ? { inicio: now.start, personaje: now.from, destinatarios: now.to } : { fin: true } }).catch(() => {})
  }
  // ---------- cola de envíos ----------
  private get account() { return Number(this.db.kv('owner')?.v ?? 0) }
  outbox(): Queued[] { return this.db.sql.all('select * from outbox where owner=? order by at, id', this.account).map((r) => ({ id: r.id, title: r.title, at: r.at, state: r.state, error: r.error, args: JSON.parse(r.args) })) }
  /** Deja un mensaje para más tarde. `at` es la hora a la que sale; 0, en cuanto haya conexión. El texto pasa del borrador a la cola en el mismo paso. */
  queue(a: SendArgs, title: string, at = 0) {
    // Al salir más tarde no se sabe quién habrá escrito: va al final.
    const { draft, rolling, start, place, ...args } = a
    this.db.tx(() => this.db.sql.run("insert into outbox(owner,title,args,at,state) values(?,?,?,?,'wait')", this.account, title, JSON.stringify(args), Math.max(0, Math.round(at))))
    if (draft) this.dropDraft(draft)
    this.emit('outbox')
    this.flush().catch(() => {})
  }
  /** Lo saca de la cola y lo devuelve como borrador. */
  unqueue(id: number) {
    const q = this.outbox().find((x) => x.id === id)
    if (!q || q.state === 'sending') return
    const a = q.args, msg = a.msg ?? 0, key = `s${a.scene}:m${msg}`
    // Si ya hay otro borrador empezado para el mismo sitio, su texto queda en el historial.
    this.putDraft({ key, game: a.game, scene: a.scene, msg, title: q.title, data: { html: a.html, notes: a.notes ?? '', from: a.from, to: a.to, polls: a.polls, serverId: msg } })
    this.db.sql.run('delete from outbox where id=?', id)
    this.emit('outbox')
  }
  requeue(id: number, at = 0) { this.db.sql.run("update outbox set at=?, state='wait', error='' where id=? and owner=? and state<>'sending'", Math.round(at), id, this.account); this.emit('outbox'); this.flush().catch(() => {}) }
  private outTimer: any
  private retryAt = 0
  flush = () => this.once('outbox', async () => {
    clearTimeout(this.outTimer)
    if (!this.user) return
    const signal = this.net.signal, set = (id: number, state: string, error = '') => { this.db.sql.run('update outbox set state=?, error=? where id=?', state, error, id); this.emit('outbox') }
    // Al arrancar puede quedar algo a medias de un cierre brusco: se trata como un intento sin respuesta.
    this.db.sql.run("update outbox set state='wait' where owner=? and state='sending'", this.account)
    for (const q of this.outbox()) {
      if (q.state !== 'wait' || q.at > Date.now()) continue
      try {
        const tried = this.db.sql.get('select tried from outbox where id=?', q.id)?.tried ?? 0
        // Un intento anterior se quedó sin respuesta: quizá llegó. Se mira antes de repetirlo, para no publicarlo dos veces.
        if (tried && !q.args.msg && (await this.arrived(q, tried))) { this.db.sql.run('delete from outbox where id=?', q.id); this.emit('outbox'); continue }
        this.db.sql.run('update outbox set tried=? where id=?', tried || Date.now(), q.id)
        set(q.id, 'sending')
        await this.send(q.args)
        this.db.sql.run('delete from outbox where id=?', q.id)
        this.emit('outbox'); this.emit('delivered', { game: q.args.game, scene: q.args.scene, title: q.title })
      } catch (e: any) {
        if (signal.aborted) return
        // Un rechazo del servidor no se arregla insistiendo; un corte o un error suyo, sí.
        if (e instanceof ApiError && e.status < 500 && e.status !== 429) { set(q.id, 'error', e.message.replace(' El borrador se conserva.', '')); this.emit('rejected', { game: q.args.game, scene: q.args.scene, title: q.title }) } else { set(q.id, 'wait', e.message); this.retryAt = Date.now() + 60_000; break }
      }
    }
    if (this.stopped) return
    const next = this.outbox().filter((x) => x.state === 'wait').map((x) => Math.max(x.at, this.retryAt))
    if (next.length) this.outTimer = setTimeout(() => this.flush().catch(() => {}), Math.min(2 ** 31 - 1, Math.max(500, Math.min(...next) - Date.now())))
  })
  private async arrived(q: Queued, since: number) {
    await this.syncScene(q.args.scene)
    const text = plain(q.args.html)
    // También quién habla: dos personas pueden escribir lo mismo casi a la vez.
    return this.db.sql.all('select text, char_id from messages where scene=? and ts>=?', q.args.scene, since - 120_000).some((m) => m.text === text && (m.char_id ?? 0) === Number(q.args.from ?? 0))
  }

  async deleteMessage(scene: number, id: number) {
    const signal = this.net.signal, r = await this.raw({ method: 'POST', path: `/partidas/borrar-mensaje/${id}` })
    signal.throwIfAborted()
    if (r.status >= 400) throw new ApiError('No se ha podido borrar el mensaje.', r.status)
    this.db.dropMessage(id)
    const game = this.db.pageInfo(scene)?.game
    if (game) this.emit(`chronology:${game}`)
    this.emit(`scene:${scene}`)
  }
  async transfer(scene: number, action: 'mover' | 'copiar', dest: number, ids: number[]) {
    const signal = this.net.signal, r = await this.json({ method: 'POST', path: `/partidas/api/escena/${scene}/mensajes/transferir`, json: { accion: action, destino: dest, ids } })
    signal.throwIfAborted()
    for (const s of [scene, dest]) this.syncScene(s).then(() => { if (!signal.aborted) this.emit(`scene:${s}`) }).catch(() => {})
    return r
  }
  roll(message: number, character: number, formula: string, reason: string, hidden: boolean) {
    const clean = reason.replace(/[:\n]/g, ' ').trim() || 'Tirada'
    return this.json({
      method: 'POST', path: '/partidas/tirada-mensaje',
      form: [['mensaje_id', message], ['personaje_id', character], ['objetivo_id', 0], ['combate_id', 0], ['oculta', String(hidden)], ['origen_campo', ''],
        ['modificador_global', 0], ['modificador_objetivo', 0], ['control', ''], ['dificultad', ''], ['incluir_dados', 1], ['tiradas', `${clean}:${formula}`]],
    })
  }

  // ---------- fichas ----------
  setField(id: number, value: string) {
    return this.json({ method: 'POST', path: '/api/fichas/campo/set-valor', form: [['valor', value], ['id', id]] })
  }

  // ---------- mensajes privados y foro ----------
  sendPm(subject: string, to: number[], html: string) { return this.json({ method: 'POST', path: '/mensajeria/api/enviar', json: { asunto: subject, destinatarios: to, texto: html, adjuntos: [] } }) }
  async readPm(conversation: number) {
    const signal = this.net.signal
    await this.json({ method: 'POST', path: '/mensajeria/api/leer', form: [['conversacion', conversation]] })
    signal.throwIfAborted()
    return this.refreshNews()
  }
  replyPm(conversation: number, to: number[], html: string, message?: number) { return this.json({ method: 'POST', path: '/mensajeria/api/responder', json: { conversacion: conversation, destinatarios: to, texto: html, mensaje: message ?? null, adjuntos: [] } }) }
  forumReply(topic: number, html: string, quote?: number) {
    const form: [string, string | number][] = [['contenido_html', html], ['clave_envio', crypto.randomUUID()]]
    if (quote) form.push(['cita_id', quote])
    return this.forumPost(`/foro/api/temas/${topic}/respuestas`, form)
  }
  forumTopic(category: number, title: string, html: string) {
    return this.forumPost('/foro/api/temas', [['categoria_id', category], ['titulo', title], ['contenido_html', html], ['clave_envio', crypto.randomUUID()]])
  }
  /** Sin reacción, quita la que hubiera. */
  forumReact(topic: number, message: number, reaction: string) { return this.forumPost(`/foro/api/mensajes/${message}/reaccion`, [['action', 'reaccion_mensaje'], ['mensaje_id', message], ['tema_id', topic], ['tipo', reaction], ['estado', reaction]]) }
  forumFollow(topic: number, on: boolean) { return this.forumPost(`/foro/api/temas/${topic}/seguimiento`, [['siguiendo', on ? 1 : 0], ['estado', on ? 1 : 0]]) }
  forumRead(topic: number, upTo: number) { return this.forumPost(`/foro/api/temas/${topic}/lectura`, [['mensaje_id', upTo]]) }
  private async forumPost(path: string, form: [string, string | number][]) {
    const r = await this.json({ method: 'POST', path, form })
    if (!r.success) throw new ApiError(r.message || 'El foro no ha aceptado el cambio.', 200)
    return r
  }

  // ---------- partidas ----------
  async createGame(title: string, system: number) {
    const signal = this.net.signal, r = await this.raw({ method: 'POST', path: '/partidas/nueva-partida', form: [['titulo', title], ['reglamento_id', system], ['formato', 'RPW']] })
    signal.throwIfAborted()
    const id = Number(/configurar-partida\/(\d+)/.exec(`${r.headers['location'] ?? ''} ${r.headers['x-final-url'] ?? ''}`)?.[1] ?? 0)
    await this.refreshNews()
    return id
  }
  setNotifications(participant: number, on: boolean) {
    return this.raw({ method: 'POST', path: `/usuarios/api/notificaciones/${participant}`, form: [['checked', on ? 1 : 0]] })
  }
  async upload(name: string, type: string, data: Uint8Array): Promise<string> {
    const r = await this.json({ method: 'POST', path: '/ficheros/subir-imagen', file: { field: 'imagen', name, type, data } })
    const url = r.url ?? r.imagen ?? r.link
    // El servidor responde 200 con `error: true`, por ejemplo sin carné umbriano.
    if (r.error || !url) throw new ApiError(r.message || 'No se ha podido subir la imagen.', 200)
    return url
  }

  // ---------- local ----------
  search(q: SearchQuery) { return this.db.search(q) }
  findInScene(scene: number, q: string) { return this.db.findInScene(scene, q) }
  entryMessages(q: EntryQuery) { return this.db.entryMessages(q) }
  sharedMusic(game: number) {
    return sharedTracks(this.db.sql.all(`select id msg, scene, json_extract(json, '$.texto') body from messages
      where game=? and instr(json, 'data-pista')>0 order by ts desc,id desc`, game))
  }
  gamePositions(game: number, scene: number) { return this.db.gamePositions(game, scene) }
  authors(game?: number) { return this.db.authors(game) }
  closedScenes(): number[] { return this.allScenes().filter((s) => s.finished).map((s) => s.id) }
  allScenes() { return this.db.sql.all("select id, game, title, info from scenes where title<>'' order by game, pos").map(({ info, ...s }) => ({ ...s, finished: info ? finished(JSON.parse(info)) : undefined, gameTitle: this.db.kv(`game:${s.game}`)?.v?.title ?? '' })) }
  /** Mensajes guardados de cada escena descargada, para saber qué falta. */
  stored(game: number): Record<number, number> { return Object.fromEntries(this.db.sql.all('select s.id, (select count(*) from messages m where m.scene=s.id) n from scenes s where s.game=? and exists(select 1 from pages p where p.scene=s.id)', game).map((r) => [r.id, r.n])) }
  localScenes(game: number) { return this.db.scenes(game) }
  // Borradores y preferencias van por cuenta: en un equipo compartido nadie ve los de otra persona.
  private own(k: string) { return `${this.db.kv('owner')?.v ?? 0}|${k}` }
  drafts() { const o = this.own(''); return this.db.drafts(o).map((d) => ({ ...d, key: d.key.slice(o.length) })) }
  draft(k: string) { return this.drafts().find((d) => d.key === k) ?? null }
  putDraft(d: Omit<Draft, 'updated'>) { this.db.putDraft({ ...d, key: this.own(d.key) }); this.emit('drafts'); return Date.now() }
  dropDraft(k: string) { this.db.dropDraft(this.own(k)); this.db.putDoc(this.own(`draft|${k}`), 'draft', 0, null, Date.now(), true); this.emit('drafts') }

  // ---------- te toca ----------
  private snoozed(): Snoozed { return this.pref('snoozed') ?? {} }
  /** Escenas que esperan una respuesta, según lo último que ha dicho la web. */
  turns(): Turn[] { return awake(toTurns(this.db.kv(`get:${MOVES}`)?.v), this.snoozed()) }
  /** Aparta una escena unos días, o hasta que escriba otra persona. */
  snooze(scene: number, days: number) {
    const t = toTurns(this.db.kv(`get:${MOVES}`)?.v).find((x) => x.id === scene), now = Date.now()
    const keep = Object.fromEntries(Object.entries(this.snoozed()).filter(([, v]) => v.until > now))
    this.setPref('snoozed', days ? { ...keep, [scene]: { until: now + days * 86_400_000, last: t?.last ?? '' } } : Object.fromEntries(Object.entries(keep).filter(([k]) => Number(k) !== scene)))
    this.emit('turns', { turns: this.turns(), due: [] })
  }
  private turnsAt = 0
  /** Se pregunta como mucho cada media hora: esto se mide en días. */
  async refreshTurns(bg = false) {
    if (bg && Date.now() - this.turnsAt < 1_800_000) return
    this.turnsAt = Date.now()
    await this.fresh(MOVES, bg)
    const l = this.turns(), a = this.pref('alerts'), after = a?.turns?.after ?? 3
    // En horas de silencio no se da por recordado nada: se avisará cuando terminen.
    if (a?.quiet && isQuiet(a.quiet, new Date())) return this.emit('turns', { turns: l, due: [] })
    const d = due(l, this.db.kv('toldTurns')?.v ?? {}, after)
    this.db.setKv('toldTurns', d.told)
    this.emit('turns', { turns: l, due: d.due })
  }

  // ---------- enciclopedia ----------
  wikiSuggestions(game: number) {
    return this.once('wiki-suggestions:' + game, async () => {
      const index = new WikiIndex(), signal = this.net.signal
      let at = 0
      for (;;) {
        signal.throwIfAborted()
        const rows = this.db.sql.all<Passage>(`select id,scene,author,text,char_id as char,
          json_extract(json,'$.emisor.url') as image
          from messages where game=? and id>? order by id limit 80`, game, at)
        for (const row of rows) index.add(row)
        if (rows.length < 80) return { terms: index.entries(game), faces: [...index.faces.values()] }
        at = rows[rows.length - 1].id
        await new Promise(resolve => setTimeout(resolve, 1))
      }
    })
  }
  wiki(game: number): Entry[] { return this.db.docs('wiki', this.own('wiki|'), game).filter((r) => !r.deleted).map((r) => cleanEntry(JSON.parse(r.data))) }
  putEntry(e: Partial<Entry>): Entry {
    checkEntrySize(e)
    const x = cleanEntry({ ...e, updated: Date.now() })
    if (!x.name) throw new Error('Ponle un nombre.')
    this.db.putDoc(this.own(`wiki|${x.id}`), 'wiki', x.game, x, x.updated)
    this.emit(`wiki:${x.game}`)
    return x
  }
  dropEntry(id: string) {
    const k = this.own(`wiki|${id}`), r = this.db.doc(k)
    if (!r) return
    this.db.putDoc(k, 'wiki', r.game, null, Date.now(), true)
    this.emit(`wiki:${r.game}`)
  }
  gameOverview(game: number) {
    const stats = this.db.sql.get<{ total: number; authors: number; week: number }>(
      `select count(*) total, count(distinct nullif(author, '')) authors, count(case when ts>=? then 1 end) week
        from messages where game=?`, Date.now() - 7 * 86_400_000, game)!
    const latest = this.db.sql.all<{ id: number; scene: number; title: string; author: string; face: string; ts: number; excerpt: string }>(
      `select m.id, m.scene, s.title, m.author, m.ts, substr(m.text, 1, 200) excerpt, coalesce(json_extract(m.json, '$.emisor.url'),'') face
       from messages m join scenes s on s.id=m.scene where m.game=? order by m.ts desc, m.id desc limit 8`, game)
    return { ...stats, latest }
  }
  /** Últimos mensajes guardados de las escenas con movimiento reciente, para el panel de dirección. */
  recent(game: number, days = 60, each = 40) {
    const since = Date.now() - days * 86_400_000
    return this.db.scenes(game).filter((s) => s.kind === 'J' && (s.last ?? 0) > since).map((s) => ({ id: s.id, title: s.title, last: s.last!, msgs: this.db.sql.all('select json from messages where scene=? order by page desc, idx desc limit ?', s.id, each).map((r) => JSON.parse(r.json)).reverse() }))
  }

  // ---------- lo que se lleva de un equipo a otro ----------
  /** Notas, borradores y enciclopedia de esta cuenta, con lo borrado. */
  syncItems(): SyncItem[] {
    const note = `pref:${this.own('notes:')}`, dead = this.own('draft|')
    return [
      ...this.db.sql.all('select k, v, ts from kv where k like ?', `${note}%`).map((r) => ({ type: 'note' as const, id: r.k.slice(note.length), updated: r.ts, data: JSON.parse(r.v) })),
      ...this.drafts().map((d) => ({ type: 'draft' as const, id: d.key, updated: d.updated, data: { game: d.game, scene: d.scene, msg: d.msg, title: d.title, data: d.data } })),
      ...this.db.docs('draft', dead).filter((r) => !this.draft(r.k.slice(dead.length))).map((r) => ({ type: 'draft' as const, id: r.k.slice(dead.length), updated: r.updated, deleted: true, data: null })),
      ...this.db.docs('wiki', this.own('wiki|')).map((r) => ({ type: 'wiki' as const, id: r.k.slice(this.own('wiki|').length), updated: r.updated, ...(r.deleted ? { deleted: true } : {}), data: JSON.parse(r.data), game: r.game })),
    ]
  }
  /** Aplica lo que llega de otro equipo cuando es más reciente. Lo que se sustituye en un borrador queda en su historial. */
  syncApply(items: SyncItem[]) {
    const news = merge(this.syncItems(), items), games = new Set<number>()
    for (const x of news) {
      if (x.type === 'note') { this.db.setKv(`pref:${this.own(`notes:${x.id}`)}`, String(x.data ?? ''), x.updated); this.emit('pref', { k: `notes:${x.id}`, v: x.data }) }
      else if (x.type === 'draft') {
        if (x.deleted) { this.db.dropDraft(this.own(x.id)); this.db.putDoc(this.own(`draft|${x.id}`), 'draft', 0, null, x.updated, true) }
        else { const old = this.draft(x.id); if (old) this.db.keepVersion(this.own(x.id), old.data); this.db.putDraft({ ...x.data, key: this.own(x.id) }, x.updated) }
        this.emit(`draft:${x.id}`)
      } else { const game = Number(x.game ?? x.data?.game ?? 0); games.add(game); this.db.putDoc(this.own(`wiki|${x.id}`), 'wiki', game, x.deleted ? null : { ...cleanEntry(x.data), id: x.id, updated: x.updated }, x.updated, x.deleted) }
    }
    if (news.some((x) => x.type === 'draft')) this.emit('drafts')
    for (const g of games) this.emit(`wiki:${g}`)
    return news.length
  }
  draftVersions(k: string) { return this.db.draftVersions(this.own(k)) }
  private prefKey(k: string) { return `pref:${GLOBAL_PREFS.has(k) ? k : this.own(k)}` }
  pref(k: string) { return this.db.kv(this.prefKey(k))?.v ?? null }
  setPref(k: string, v: unknown) { this.db.setKv(this.prefKey(k), v); this.emit('pref', { k, v }) }
  stats() { return { ...this.db.stats(this.own('')), net: this.net.stats() } }
  clearCache() {
    this.indexes.clear(); this.tried.clear()
    this.emit('indexReset')
    this.db.clearCache()
    return this.refreshNews()
  }
  sceneText(scene: number) { return this.db.sql.all('select author, text, ts from messages where scene=? order by page, idx', scene) }

  // ---------- ciclo ----------
  async start() {
    for (const m of this.db.sql.all('select scene from marks')) this.later(() => this.restoreMark(m.scene)).catch(() => {})
    const tick = async () => {
      if (this.stopped) return
      if (this.user && this.net.calm) {
        // Lo demás solo si la web responde: con fallos no se le pide nada más.
        await this.refreshNews(true).then(() => {
          if (this.outbox().some((q) => q.state === 'wait' && q.at <= Date.now())) this.flush().catch(() => {})
          this.refreshTurns(true).catch(() => {})
        }).catch(this.late)
      }
      if (this.stopped) return
      // Un pequeño azar evita que muchos equipos pregunten a la vez.
      this.timer = setTimeout(tick, this.interval * (0.9 + Math.random() * 0.2))
    }
    this.flush().catch(() => {})
    await tick()
  }
  stop() { this.stopped = true; clearTimeout(this.timer); clearTimeout(this.outTimer); this.invalidate() }
}

/** Métodos que la interfaz puede invocar. Lista cerrada: lo que no está aquí no se expone. */
export const EXPOSED = [
  'login', 'whoami', 'me', 'act', 'html', 'logout', 'cached', 'fresh', 'games', 'pmCount', 'refreshNews', 'scenes', 'sceneEdit', 'saveScene', 'moveScene', 'deleteScene',
  'cachedPage', 'openPage', 'locate', 'markUnread', 'indexGame', 'indexStatus', 'composeInfo', 'send', 'post', 'endChain', 'writing', 'deleteMessage', 'transfer', 'roll', 'setField', 'sendPm', 'replyPm', 'readPm',
  'forumReply', 'forumTopic', 'forumReact', 'forumFollow', 'forumRead', 'createGame', 'setNotifications', 'upload', 'search', 'sharedMusic', 'gamePositions', 'authors', 'allScenes', 'closedScenes',
  'localScenes', 'drafts', 'draft', 'putDraft', 'dropDraft', 'draftVersions', 'pref', 'setPref', 'stats', 'clearCache', 'sceneText',
  'outbox', 'queue', 'unqueue', 'requeue', 'turns', 'snooze', 'refreshTurns', 'wiki', 'wikiSuggestions', 'putEntry', 'dropEntry', 'entryMessages', 'findInScene', 'recent', 'gameOverview', 'stored',
] as const satisfies readonly (keyof Backend)[]
export type Exposed = (typeof EXPOSED)[number]
