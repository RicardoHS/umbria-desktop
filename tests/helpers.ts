import { DatabaseSync } from 'node:sqlite'
import type { Req, Res, Sql } from '../src/core/types'

export function memorySql(): Sql {
  const db = new DatabaseSync(':memory:')
  return {
    exec: (s) => db.exec(s), run: (s, ...p) => void db.prepare(s).run(...p),
    all: (s, ...p) => db.prepare(s).all(...p) as any, get: (s, ...p) => db.prepare(s).get(...p) as any,
  }
}

/** Imita lo medido en la web real: leer mensajes los marca como leídos y set-marcador restaura la marca. */
export class FakeUmbria {
  msgs: { id: number; texto: string; autor: string }[] = []
  unreadFrom = Infinity
  perPage = 20
  log: string[] = []
  fail: ((r: Req) => boolean) | null = null
  sceneForm: any = { id_escena: '7', id_partida: 1, titulo_escena: 'Taberna', texto_escena: '<p>Hola</p>', tipo_escena: 'J', posicion: 3, publica: '0', acepta_vips: '1', escritura_vips: '0', escritura_publica: '0', adultos: '0', finalizada: '0', pueden_leer: [5, 6], pueden_escribir: [5], destinatarios_defecto: [5], visibles: [5, 6] }
  saved: [string, string | number][] = []
  add(n: number, unread = false) {
    for (let i = 0; i < n; i++) {
      const id = (this.msgs.at(-1)?.id ?? 100) + 1
      this.msgs.push({ id, texto: `<p>Mensaje ${id}</p>`, autor: 'Aldara' })
      if (unread && this.unreadFrom === Infinity) this.unreadFrom = id
    }
  }
  unread() { return this.msgs.filter((m) => m.id >= this.unreadFrom).length }
  transport = async (r: Req): Promise<Res> => {
    this.log.push(`${r.method ?? 'GET'} ${r.path}`)
    if (this.fail?.(r)) throw new Error('Sin conexión')
    const ok = (b: unknown, headers = {}): Res => ({ status: 200, body: typeof b === 'string' ? b : JSON.stringify(b), headers })
    const u = new URL(r.path, 'https://x')
    if (/\/escena\/\d+\/mensajes$/.test(u.pathname)) {
      const pages = Math.max(1, Math.ceil(this.msgs.length / this.perPage))
      const target = u.searchParams.get('message_id') ? Number(u.searchParams.get('message_id')) : this.unreadFrom
      let page = Number(u.searchParams.get('pg')) || 0
      if (!page) { const i = this.msgs.findIndex((m) => m.id >= target); page = i < 0 ? pages : Math.floor(i / this.perPage) + 1 }
      const messages = this.msgs.slice((page - 1) * this.perPage, page * this.perPage).map((m) => ({
        id: m.id, texto: m.texto, notas: '', footnotes: '', fecha: m.id, leido: m.id < this.unreadFrom, gm_only: false, emisor: { nombre: m.autor, url: '' },
        destinatarios: [], tiradas: [], encuestas: [], tableros: [], etiquetas: [], permisos: {}, permalink: '',
      }))
      this.unreadFrom = Infinity
      return ok({ meta: { partida: { id: 1, title: 'P' }, escena: { title: 'Taberna' }, per_page: 20, page, pages, messages: this.msgs.length, permissions: { nuevo_mensaje: true }, target_message: 0 }, messages })
    }
    const mark = /set-marcador\/(\d+)/.exec(u.pathname)
    if (mark) { this.unreadFrom = Number(mark[1]); return ok('ok') }
    if (u.pathname.includes('get-novedades')) {
      const n = this.unread()
      const g = { id: 1, titulo: 'P', rol: 'jugador', estado: 'J', url_imagen: '', ultimo_movimiento: null, novedades: n ? [{ url: '/partidas/escena/7', titulo: 'Taberna', cantidad: n, mensajes_direccion: 0, ultimo_movimiento: `2026-01-01T00:${this.msgs.at(-1)!.id}` }] : [] }
      return ok({ jugador: { con_novedades: n ? [g] : [], sin_novedades: n ? [] : [g] } })
    }
    if (u.pathname.includes('get-permisos')) return ok(this.sceneForm)
    if (u.pathname.endsWith('set-permisos')) { this.saved = r.form!; return ok({ success: true, url_escena: 'https://x/partidas/escena/7/' }) }
    if (u.pathname.includes('refresh-escenas')) return ok('<div class="scene scene-type-j" data-id="7"><h2><a href="/partidas/escena/7/">Taberna</a></h2><div class="scene__description"> <p>Hola</p> </div> </div>')
    if (u.pathname.endsWith('/api/mensaje')) { if ((r.json as any).personaje === 0) return { status: 400, body: '', headers: {} }; const id = this.msgs.at(-1)!.id + 1; this.msgs.push({ id, texto: (r.json as any).texto, autor: 'Yo' }); return { status: 201, body: '', headers: { message_id: String(id) } } }
    if (u.pathname.includes('bandeja')) return ok({ conversaciones: [], contadores: {} })
    return { status: 404, body: '', headers: {} }
  }
}
