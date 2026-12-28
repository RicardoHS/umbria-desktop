/**
 * Cliente mínimo de Socket.IO 2 (Engine.IO 3) sobre WebSocket, que es lo que habla el servidor.
 * Una sola conexión para todos los espacios (avisos, chat, tableros), con reconexión espaciada.
 */
type Fn = (...a: any[]) => void
export class Socket {
  private ws: WebSocket | null = null
  private spaces = new Map<string, { on: Map<string, Set<Fn>>; ready: boolean; out: string[] }>()
  private acks = new Map<number, Fn>()
  private extra = new Map<string, string>()
  private id = 0
  private tries = 0
  private beat: any
  private retry: any
  private alive: any
  private stopped = false

  /** `query` se pide en cada conexión: la sesión puede haber cambiado. */
  constructor(private host: string, private query: () => Promise<Record<string, string> | null>, private status: (up: boolean) => void, private make = (u: string) => new WebSocket(u)) {}

  get up() { return this.ws?.readyState === 1 }
  private qs = ''
  private connecting = false
  private generation = 0
  async connect() {
    if (this.ws || this.stopped || this.connecting || !this.spaces.size) return
    const generation = this.generation
    this.connecting = true
    const q = await this.query().catch(() => null)
    if (generation !== this.generation) return
    this.connecting = false
    if (!q || this.stopped || this.ws) return
    this.qs = new URLSearchParams(q).toString()
    const ws = (this.ws = this.make(`${this.host.replace(/^http/, 'ws')}/socket.io/?${this.qs}&EIO=3&transport=websocket`))
    ws.onmessage = (m) => { if (this.ws === ws && typeof m.data === 'string') this.packet(m.data) }
    ws.onclose = () => { if (this.ws === ws) this.drop() }
    ws.onerror = () => {}
  }
  private drop() {
    clearInterval(this.beat); clearTimeout(this.alive)
    const ws = this.ws; this.ws = null
    try { ws?.close() } catch { /* ya cerrado */ }
    for (const s of this.spaces.values()) s.ready = false
    this.acks.clear(); this.status(false)
    clearTimeout(this.retry)
    if (!this.stopped && this.spaces.size) this.retry = setTimeout(() => this.connect(), Math.min(120_000, 2000 * 2 ** this.tries++) * (0.7 + Math.random() * 0.6))
  }
  private packet(p: string) {
    if (p[0] === '0') {
      const { pingInterval = 25_000, pingTimeout = 20_000 } = JSON.parse(p.slice(1))
      this.beat = setInterval(() => {
        this.ws?.send('2')
        clearTimeout(this.alive); this.alive = setTimeout(() => this.drop(), pingTimeout)
      }, pingInterval)
      for (const ns of this.spaces.keys()) this.join(ns)
    } else if (p[0] === '3') clearTimeout(this.alive)
    else if (p[0] === '4') this.message(p.slice(1))
  }
  private message(p: string) {
    const m = /^(\d)(\/[^,?]*)?(?:\?[^,]*)?,?(\d+)?([\s\S]*)$/.exec(p)
    if (!m) return
    const [, type, ns = '/', ack, body] = m, s = this.spaces.get(ns)
    if (type === '0' && s) {
      s.ready = true; this.tries = 0
      for (const x of s.out.splice(0)) this.ws!.send(x)
      this.status(true); this.fire(ns, 'connect')
    } else if (type === '1' && s) { s.ready = false; this.fire(ns, 'disconnect') }
    else if (type === '4') this.fire(ns, 'error', body)
    else if (type === '2') { const [e, ...a] = JSON.parse(body); this.fire(ns, e, ...a) }
    else if (type === '3' && ack) { const f = this.acks.get(+ack); this.acks.delete(+ack); f?.(...JSON.parse(body || '[]')) }
  }
  private fire(ns: string, e: string, ...a: any[]) { this.spaces.get(ns)?.on.get(e)?.forEach((f) => f(...a)) }
  private join(ns: string) { if (this.ws?.readyState === 1) this.ws.send(`40${ns}?${this.qs}${this.extra.get(ns) ?? ''},`) }
  /** Datos propios de un espacio al entrar en él; hay que darlos antes del primer `on`. */
  with(ns: string, q: Record<string, string>) { this.extra.set(ns, `&${new URLSearchParams(q)}`) }

  on(ns: string, e: string, f: Fn) {
    let s = this.spaces.get(ns)
    if (!s) { this.spaces.set(ns, (s = { on: new Map(), ready: false, out: [] })); if (this.up) this.join(ns); else this.connect() }
    if (!s.on.has(e)) s.on.set(e, new Set())
    s.on.get(e)!.add(f)
  }
  emit(ns: string, e: string, args: any[], ack?: Fn) {
    const s = this.spaces.get(ns)
    if (!s) throw new Error('Canal cerrado')
    let id = ''
    if (ack) { id = String(++this.id); this.acks.set(this.id, ack) }
    const p = `42${ns},${id}${JSON.stringify([e, ...args])}`
    if (s.ready) this.ws!.send(p); else s.out.push(p)
  }
  ready(ns: string) { return !!this.spaces.get(ns)?.ready }
  leave(ns: string) {
    this.extra.delete(ns)
    if (!this.spaces.delete(ns)) return
    if (this.up) this.ws!.send(`41${ns},`)
    if (!this.spaces.size) { clearTimeout(this.retry); this.drop() }
  }
  /** Tras suspender el equipo la conexión suele estar muerta sin saberlo. */
  wake() { this.tries = 0; if (this.ws) this.drop(); clearTimeout(this.retry); this.connect() }
  close() {
    this.stopped = true
    this.generation++
    this.connecting = false
    this.qs = ''
    this.tries = 0
    clearTimeout(this.retry)
    this.spaces.clear()
    this.extra.clear()
    this.acks.clear()
    if (this.ws) this.drop()
  }
  open() { this.stopped = false }
}
