import { doc } from './read'

/** Búsqueda en los textos del servidor: lenta, pero llega a lo que no se ha descargado. */
export interface Found { url: string; title: string; meta: string; excerpt: string }
export interface Group { kind: string; title: string; total: number; list: Found[]; page: number; end: boolean }
export const KINDS = ['mensaje', 'escena', 'personaje', 'anexo', 'tablero', 'combate'] as const
export const MIN = 3

export const quickPath = (game: number, q: string) => `/partidas/api/buscar-partida/${game}/?q=${encodeURIComponent(q)}`
export const pagePath = (game: number, q: string, kind: string, page: number) => `/partidas/buscar-texto?id_partida=${game}&texto_buscar=${encodeURIComponent(q)}&tipo=${kind}&pg=${page}`

const squash = (s?: string | null) => (s ?? '').replace(/\s+/g, ' ').trim()
export function quick(data: any): Group[] {
  return (data?.grupos ?? []).filter((g: any) => (KINDS as readonly string[]).includes(g.tipo)).map((g: any) => {
    const list = (g.resultados ?? []).map((r: any): Found => ({ url: r.url, title: squash(doc(r.titulo ?? '').body.textContent) || 'Sin título', meta: squash(r.meta), excerpt: squash(doc(r.fragmento ?? '').body.textContent) }))
    return { kind: g.tipo, title: g.titulo, total: g.total ?? list.length, list, page: 0, end: list.length >= (g.total ?? 0) }
  })
}
export function results(html: string): Found[] {
  return [...doc(html).querySelectorAll('.buscador-pagina__resultado')].flatMap((e) => {
    const a = e.querySelector('h3 a'), url = a?.getAttribute('href')
    if (!url) return []
    const meta = e.querySelector('.buscador-pagina__resultado-meta'), rest = [...e.querySelectorAll('p')].filter((x) => x !== meta).map((x) => squash(x.textContent)).filter(Boolean)
    return [{ url, title: squash(a!.textContent) || 'Sin título', meta: squash(meta?.textContent), excerpt: rest.join(' ') }]
  })
}
/** Añade una página. La primera repite lo que ya vino en el resumen; si una no trae nada nuevo, no hay más. */
export function extend(g: Group, page: number, found: Found[]) {
  const seen = new Set(g.list.map((x) => x.url)), fresh = found.filter((x) => !seen.has(x.url) && seen.add(x.url))
  g.list.push(...fresh)
  g.page = page
  g.end = !found.length || g.list.length >= g.total || (page > 1 && !fresh.length)
}
/** Parte el texto por lo buscado para resaltarlo, sin distinguir mayúsculas ni tildes. */
export function marks(text: string, q: string): { t: string; hit: boolean }[] {
  const bare = (s: string) => [...s].map((c) => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()[0] ?? c).join('')
  const chars = [...text], flat = bare(text), words = bare(q.replace(/["«»“”]/g, ' ')).split(/\s+/).filter((w) => w.length > 1), on = chars.map(() => false)
  if ([...flat].length !== chars.length) return [{ t: text, hit: false }]
  for (const w of words) for (let i = flat.indexOf(w); i >= 0; i = flat.indexOf(w, i + w.length)) on.fill(true, i, i + w.length)
  const out: { t: string; hit: boolean }[] = []
  chars.forEach((c, i) => { const last = out.at(-1); if (last && last.hit === on[i]) last.t += c; else out.push({ t: c, hit: on[i] }) })
  return out
}
