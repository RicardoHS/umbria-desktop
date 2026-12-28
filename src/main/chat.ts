import type { Session } from 'electron'
import type { Backend } from '../core/backend'
import { Socket } from './socket'
import { ORIGIN } from './transport'

const EVENTS = ['createMessage', 'addMessages', 'createChannel', 'updateChannel', 'joinChannel', 'leaveChannel', 'createSpeaker', 'updateSpeaker', 'updateSpeakers', 'writing']

/** Chat y avisos en tiempo real. Vive aquí para que el identificador de sesión no llegue a la interfaz. */
export class Realtime {
  readonly sock: Socket
  private listening = false
  private room: any = null
  private me: any = null
  private last = 0
  private again: any

  constructor(ses: Session, private backend: Backend, private emit: (e: string, p?: any) => void) {
    this.sock = new Socket('https://sockets.comunidadumbria.com', async () => {
      const [c] = await ses.cookies.get({ url: ORIGIN, name: 'sessionid' })
      return c ? { auth: c.value, session_cookie_name: 'sessionid' } : null
    }, (up) => { backend.live = up && this.sock.ready('/notifications'); if (!up) this.boardUp(false) })
  }
  listen() {
    if (this.listening) return
    this.listening = true
    this.sock.open()
    // Al (re)conectar se pregunta una vez, por si llegó algo mientras no había conexión.
    this.sock.on('/notifications', 'connect', () => { this.backend.live = true; this.ping() })
    this.sock.on('/notifications', 'notification', () => this.ping())
    this.sock.on('/notifications', 'notification_updated', () => this.ping())
  }
  /** El primer aviso se atiende ya; los siguientes se juntan en una sola consulta cada 5 s. */
  private ping() {
    clearTimeout(this.again)
    const wait = Math.max(0, this.last + 5000 - Date.now())
    this.again = setTimeout(() => { this.last = Date.now(); this.backend.refreshNews(true, true).catch(() => {}) }, wait)
  }
  close() { this.listening = false; this.last = 0; clearTimeout(this.again); this.sock.close(); this.backend.live = false; this.room = this.me = null; this.table = 0 }

  private ask(event: string, data: any, opts: any = {}): Promise<any> {
    return new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error('El chat no responde.')), 12_000)
      this.sock.emit('/chat', event, [data, opts], (r: any) => { clearTimeout(t); r?.error ? no(new Error(String(r.error))) : ok(r) })
    })
  }
  async open(game: number | null) {
    this.leave()
    const signal = this.backend.net.signal
    await new Promise<void>((ok, no) => {
      const t = setTimeout(() => no(new Error('No se ha podido conectar con el chat.')), 12_000)
      const done = (f: () => void) => () => { clearTimeout(t); f() }
      this.sock.on('/chat', 'connect', done(() => { if (this.room) this.emit('chat', { e: 'reconnect', p: {} }); ok() }))
      this.sock.on('/chat', 'ban', done(() => no(new Error('No tienes acceso a este chat.'))))
      for (const e of EVENTS) this.sock.on('/chat', e, (p: any) => this.emit('chat', { e, p }))
    })
    signal.throwIfAborted()
    const { created } = await this.ask('createChat', { key: game ? String(game) : 'general' })
    signal.throwIfAborted()
    this.room = created
    const u = await this.backend.fresh(`/chats/api/usuario/${game ?? 0}`)
    signal.throwIfAborted()
    if (!u.permisos && game) throw new Error('No participas en esta partida.')
    let alias = u.username, avatar = u.avatar, pj_id: number | undefined
    if (game) {
      const own = (await this.backend.fresh(`/partidas/api/get-pjs/${game}`)).find((p: any) => p.por_defecto)
      signal.throwIfAborted()
      if (own) { alias = own.nombre; avatar = own.imagen; pj_id = own.id }
    }
    const speaker = (await this.ask('createSpeaker', { alias, username: u.username, avatar, chat: created._id, user: this.backend.user?.id, permission: u.permisos, pj_id }, { room: created._id })).created
    signal.throwIfAborted()
    this.me = speaker
    const names: string[] = (created.channels ?? []).map((c: any) => c.name)
    for (const name of names.length ? names : ['Off-topic'])
      this.sock.emit('/chat', 'createChannel', [{ chat: created._id, name, autojoin: !names.length }, { room: created._id }])
    return { chat: created, me: this.me }
  }
  send(channel: string, content: string) {
    if (!this.me || !this.sock.ready('/chat')) throw new Error('El chat no está conectado.')
    this.sock.emit('/chat', 'createMessage', [{ speaker: this.me, content, channel }, { room: channel }])
  }
  private table = 0
  private boardUp(up: boolean) { if (this.table) this.emit('board', { board: this.table, up }) }
  /** Tableros: la sala la decide la dirección al entrar, así que cambiar de tablero es salir y volver a entrar. */
  board(a: { open?: number; close?: number; board?: number; event?: Record<string, unknown> }) {
    const ns = '/tableros'
    if (a.open && a.open === this.table) this.boardUp(this.sock.ready(ns))
    else if (a.open) {
      this.boardUp(false); this.sock.leave(ns); this.table = Number(a.open)
      this.sock.with(ns, { tablero_id: String(this.table) })
      this.sock.on(ns, 'connect', () => this.boardUp(true))
      this.sock.on(ns, 'disconnect', () => this.boardUp(false))
      this.sock.on(ns, 'emision-io', (event: any) => this.emit('board', { board: this.table, event }))
    } else if (a.close && a.close === this.table) { this.sock.leave(ns); this.table = 0 }
    else if (a.event && a.board === this.table && this.sock.ready(ns)) this.sock.emit(ns, 'server', [{ ...a.event, event: 'emision-io', broadcast: true }])
    return true
  }
  leave() { this.sock.leave('/chat'); this.room = this.me = null }
}
