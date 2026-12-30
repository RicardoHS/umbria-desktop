/** Árbol de anexos: la web lo entrega entero en una petición y cada carpeta trae su propio orden. */
export interface Node { kind: 'folder' | 'item'; id: number; depth: number; data: any; parent: any | null; first: boolean; last: boolean }

export const TYPES: Record<string, { name: string; icon: string; ask: string }> = {
  T: { name: 'Texto', icon: 'edit', ask: '' }, I: { name: 'Imagen', icon: 'image', ask: 'Dirección de la imagen' }, F: { name: 'Enlace', icon: 'link', ask: 'Dirección de la web o del fichero' }, E: { name: 'Enlace', icon: 'link', ask: 'Dirección' },
  ME: { name: 'Mensaje de una escena', icon: 'forum', ask: 'Número o enlace del mensaje' }, P: { name: 'Personaje', icon: 'user', ask: 'Personaje' }, AR: { name: 'Historia de Autorol', icon: 'compass', ask: 'Historia' },
}
/** Carpetas y elementos mezclados en el orden guardado; lo que falte en él va al final. */
export function content(f: any): { kind: 'folder' | 'item'; data: any }[] {
  const all = new Map<string, { kind: 'folder' | 'item'; data: any }>([...(f.carpetas ?? []).map((x: any) => [`folder:${x.id}`, { kind: 'folder', data: x }]), ...(f.items ?? []).map((x: any) => [`item:${x.id}`, { kind: 'item', data: x }])])
  const out = []
  for (const k of [...(f.orden_contenido ?? []), ...all.keys()]) { const x = all.get(k); if (x) { out.push(x); all.delete(k) } }
  return out
}
export function rows(folders: any[], open: Set<number>, match?: (title: string) => boolean): Node[] {
  const out: Node[] = []
  const walk = (list: { kind: 'folder' | 'item'; data: any }[], depth: number, parent: any, shown: boolean): boolean => {
    let any = false
    list.forEach((x, i) => {
      const self = !match || match(x.data.titulo ?? ''), at = out.length
      out.push({ kind: x.kind, id: x.data.id, depth, data: x.data, parent, first: i === 0, last: i === list.length - 1 })
      const kids = x.kind === 'folder' && (match || open.has(x.data.id)) ? walk(content(x.data), depth + 1, x.data, shown || (!!match && self)) : false
      if (match && !self && !kids && !shown) out.splice(at, 1)
      else any = true
    })
    return any
  }
  walk(folders.map((data) => ({ kind: 'folder' as const, data })), 0, null, false)
  return out
}
/** Todas las carpetas, para elegir destino. */
export const folders = (list: any[], depth = 0): { id: number; name: string }[] => list.flatMap((f) => (f.puede_editar ? [{ id: f.id, name: `${'\u2003'.repeat(depth)}${f.titulo}` }] : []).concat(folders(f.carpetas ?? [], depth + 1)))
/** Carpetas con personajes, contando los de sus subcarpetas, para llevarlos juntos a un tablero. El árbol solo dice cuántos hay, no quiénes. */
export const crowds = (list: any[], path = ''): { id: number; name: string; count: number }[] => {
  const many = (f: any): number => (f.items ?? []).filter((x: any) => x.tipo === 'P').length + (f.carpetas ?? []).reduce((t: number, x: any) => t + many(x), 0)
  return list.flatMap((f) => { const name = path ? `${path} › ${f.titulo}` : f.titulo, count = many(f); return count ? [{ id: f.id, name, count }, ...crowds(f.carpetas ?? [], name)] : [] })
}
/** El identificador de los anexos no es el de la partida: va escrito en su página. */
export const rootId = (html: string) => Number(/<info-partida[^>]*?\s:id="(\d+)"/.exec(html)?.[1] ?? 0)

/** Qué trae un archivo para importar: una copia de anexos o una lista de textos sueltos. */
export function annexFile(raw: string, folder: number): { kind: 'annex' | 'texts'; json: string; count: number } {
  let data: any
  try { data = JSON.parse(raw) } catch { throw new Error('El archivo no contiene datos JSON válidos.') }
  const size = (json: string) => new TextEncoder().encode(json).length
  if (Array.isArray(data)) {
    if (!folder) throw new Error('Este archivo solo trae textos sueltos: elige antes la carpeta donde ponerlos.')
    if (!data.length || data.length > 100) throw new Error('El archivo debe traer entre 1 y 100 textos.')
    data.forEach((x, i) => { if (typeof x?.titulo !== 'string' || !x.titulo.trim() || x.titulo.length > 250 || typeof x.texto !== 'string' || !x.texto.trim()) throw new Error(`Al texto número ${i + 1} le falta el título o el contenido.`) })
    const json = JSON.stringify(data)
    if (size(json) > 300 * 1024) throw new Error('El archivo de textos pesa más de 300 KB.')
    return { kind: 'texts', json, count: data.length }
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.carpetas)) throw new Error('El archivo no es una copia de anexos de Comunidad Umbría.')
  const json = JSON.stringify(data), many = (l: any[]): number => l.reduce((t, f) => t + (f?.items?.length ?? 0) + many(f?.carpetas ?? []), 0)
  if (size(json) > 5 * 2 ** 20) throw new Error('El archivo pesa más de 5 MB.')
  return { kind: 'annex', json, count: many(data.carpetas) }
}

/** Código de un vídeo de YouTube a partir de cualquiera de sus direcciones. */
export function youtubeId(s: string): string {
  const v = s.trim()
  if (/^[\w-]{11}$/.test(v)) return v
  try {
    const u = new URL(/^https?:/i.test(v) ? v : `https://${v}`), h = u.hostname.replace(/^(www|m|music)\./, '')
    const id = h === 'youtu.be' ? u.pathname.slice(1).split('/')[0] : h === 'youtube.com' || h === 'youtube-nocookie.com' ? u.searchParams.get('v') ?? /^\/(?:shorts|live|v|embed)\/([^/]+)/.exec(u.pathname)?.[1] : ''
    return id && /^[\w-]{11}$/.test(id) ? id : ''
  } catch { return '' }
}
export const clock = (ms?: number | null) => { if (!ms) return ''; const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
/** Qué suena después: en orden, o nada si la lista es manual. */
export function nextTrack(list: any, id: number): any | null {
  const t = list.pistas, i = t.findIndex((x: any) => x.id === id)
  if (i < 0) return null
  if (t[i].repetir) return t[i]
  if (list.modo !== 'secuencial') return null
  return t[i + 1] ?? (list.repetir ? t[0] : null)
}
/** Marca que la web convierte en un botón de reproducción dentro de un mensaje. */
export function trackMark(t: { id: number; titulo: string }): string {
  const s = Object.assign(document.createElement('span'), { className: 'umbria-pista', textContent: `${t.titulo || 'Pista'} · ▶` })
  s.dataset.pista = String(t.id)
  return s.outerHTML
}
