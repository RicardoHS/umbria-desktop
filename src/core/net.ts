import type { Req, Res, Transport } from './types'

export class SessionEnded extends Error {
  constructor() { super('La sesión ha cambiado.') }
}

export interface Limits { user: number; background: number; burst: number; perMinute: number; gap: number }
export const LIMITS: Limits = { user: 4, background: 1, burst: 20, perMinute: 60, gap: 1000 }

/**
 * Único paso hacia el servidor. Su trabajo es que la aplicación nunca sea una carga para la web:
 * - lo que pide el usuario va antes que lo que hace la aplicación por su cuenta;
 * - hay un tope de peticiones a la vez y por minuto, y las iguales se comparten;
 * - si el servidor va lento, falla o pide calma (429/503), se frena y lo automático se detiene.
 */
export class Net {
  private controller = new AbortController()
  get signal() { return this.controller.signal }
  private queue: { r: Req; ok: (r: Res) => void; no: (e: unknown) => void }[] = []
  private running = { user: 0, background: 0 }
  private tokens: number
  private refilled: number
  private flying = new Map<string, Promise<Res>>()
  private pausedUntil = 0
  private bgAfter = 0
  private failures = 0
  private timer: any
  private hits: number[] = []
  /** Media móvil de la respuesta del servidor, en ms. */
  latency = 0

  constructor(private transport: Transport, readonly limits: Limits = { ...LIMITS }, private now = () => Date.now()) {
    this.tokens = limits.burst
    this.refilled = now()
  }

  send = (r: Req): Promise<Res> => {
    const get = !r.method || r.method === 'GET'
    const same = get ? this.flying.get(r.path) : undefined
    if (same) {
      // Si el usuario pide lo que ya esperaba en segundo plano, adelanta la cola.
      if (!r.bg) { const q = this.queue.find((x) => x.r.path === r.path && x.r.bg); if (q) { q.r = { ...q.r, bg: false }; this.pump() } }
      return same
    }
    const p = new Promise<Res>((ok, no) => { this.queue.push({ r, ok, no }); this.pump() })
    if (get) {
      this.flying.set(r.path, p)
      const end = () => { if (this.flying.get(r.path) === p) this.flying.delete(r.path) }
      p.then(end, end)
    }
    return p
  }

  /** Invalida también transportes que no admitan cancelación. Conserva el presupuesto y las pausas del servidor. */
  cancel() {
    this.controller.abort(new SessionEnded())
    this.controller = new AbortController()
    this.running = { user: 0, background: 0 }
    clearTimeout(this.timer)
    for (const q of this.queue.splice(0)) q.no(new SessionEnded())
    this.flying.clear()
  }

  /** Lo automático espera mientras el servidor esté apurado. */
  get calm() { return this.now() >= this.pausedUntil }
  stats() {
    const hour = this.now() - 3_600_000
    this.hits = this.hits.filter((t) => t > hour)
    return { hour: this.hits.length, minute: this.hits.filter((t) => t > this.now() - 60_000).length, latency: Math.round(this.latency), waiting: this.queue.length, paused: Math.max(0, this.pausedUntil - this.now()) }
  }

  private pump = () => {
    clearTimeout(this.timer)
    const t = this.now(), L = this.limits
    this.tokens = Math.min(L.burst, this.tokens + ((t - this.refilled) / 60_000) * L.perMinute)
    this.refilled = t
    for (;;) {
      let i = this.queue.findIndex((q) => !q.r.bg), bg = false
      if (i >= 0 && this.running.user >= L.user) i = -1
      if (i < 0 && !this.queue.some((q) => !q.r.bg) && !this.running.user && this.running.background < L.background && t >= this.bgAfter && t >= this.pausedUntil) { i = this.queue.findIndex((q) => q.r.bg); bg = true }
      if (i < 0) break
      if (this.tokens < 1) break
      this.tokens--
      this.run(this.queue.splice(i, 1)[0], bg)
    }
    if (this.queue.length) {
      // Una petición en curso ya vuelve a llamar a pump al terminar.
      const user = this.queue.some((q) => !q.r.bg)
      if (user ? this.running.user >= L.user : this.running.user || this.running.background >= L.background) return
      const token = (1 - this.tokens) * 60_000 / L.perMinute
      const delay = Math.max(1, token, user ? 0 : Math.max(this.pausedUntil, this.bgAfter) - t)
      this.timer = setTimeout(this.pump, Math.min(2_147_483_647, Math.ceil(delay)))
    }
  }
  private async run(q: (typeof this.queue)[number], bg: boolean) {
    const kind = bg ? 'background' : 'user', t0 = this.now()
    const signal = this.signal
    const cancel = () => q.no(signal.reason)
    signal.addEventListener('abort', cancel, { once: true })
    const running = this.running
    running[kind]++
    this.hits.push(t0)
    try {
      const res = await this.transport(q.r, signal)
      if (signal.aborted) return
      const ms = this.now() - t0
      this.latency = this.latency ? this.latency * 0.8 + ms * 0.2 : ms
      if (res.status === 429 || res.status >= 500) {
        const retry = res.headers['retry-after']?.trim()
        this.slow(retry && /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry || '') - this.now())
      } else this.failures = 0
      q.ok(res)
    } catch (e) {
      if (!signal.aborted) { this.slow(); q.no(e) }
    } finally {
      signal.removeEventListener('abort', cancel)
      running[kind]--
      // Cuanto más tarda el servidor, más se espacia lo automático.
      if (bg && !signal.aborted) this.bgAfter = this.now() + Math.max(this.limits.gap, this.latency * 2)
      this.pump()
    }
  }
  private slow(ms = 0) {
    this.failures++
    const backoff = Math.min(300_000, 5000 * 2 ** (this.failures - 1))
    this.pausedUntil = Math.max(this.pausedUntil, this.now() + Math.max(ms || 0, backoff))
  }
}
