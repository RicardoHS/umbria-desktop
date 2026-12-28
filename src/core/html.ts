import { readMeta, stripMeta } from './meta'
import { flag } from './scene-status'
import type { Scene } from './types'

const NAMED: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", lbrace: '{', rbrace: '}',
  hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»', iexcl: '¡', iquest: '¿',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', ldquo: '“', rdquo: '”',
}
const point = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '')

export const decode = (s: string) =>
  s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d, x, n) =>
    d ? point(+d) : x ? point(parseInt(x, 16)) : (NAMED[n] ?? all))

/** Texto plano para el índice de búsqueda y los extractos. */
export const plain = (html: string) =>
  decode(
    html
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<\/?(p|div|br|li|h\d|blockquote|tr|td|hr)\b[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, ''),
  ).replace(/\s+/g, ' ').trim()

/** Contenido hasta el </div> que cierra el bloque ya abierto, contando los anidados. */
function untilClose(html: string): string {
  let depth = 1
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<(\/?)div\b[^>]*>/gi)) {
    if (m[0].startsWith('<!--')) continue
    depth += m[1] ? -1 : 1
    if (!depth) return html.slice(0, m.index)
  }
  return html
}

/** Lista de escenas a partir del fragmento HTML de /partidas/api/refresh-escenas/. */
export function parseScenes(html: string, game: number): Scene[] {
  const tags = [...html.matchAll(/<div\b[^>]*\bclass\s*=\s*["'][^"']*\bscene-type-\w+[^"']*["'][^>]*>/gi)]
  return tags.map(([tag], pos) => {
    const chunk = html.slice(tags[pos].index, tags[pos + 1]?.index)
    const kind = (/scene-type-(\w+)/i.exec(tag)?.[1] ?? 'j').toUpperCase()
    const id = Number(/\bdata-id\s*=\s*["'](\d+)["']/i.exec(tag)?.[1])
    const title = plain(/<a\b[^>]*\bhref=["']\/partidas\/escena\/[^>]*>([\s\S]*?)<\/a>/i.exec(chunk)?.[1] ?? '')
    const raw = /<div\b[^>]*\bclass=["']scene__description["'][^>]*>([\s\S]*)/i.exec(chunk)?.[1] ?? ''
    const desc = untilClose(raw).trim().replace(/&(l|r)brace;/g, (_, c) => (c === 'l' ? '{' : '}'))
    // El texto libre de la descripción puede mencionar una escena cerrada.
    const header = chunk.split(/<div\b[^>]*\bscene__description\b/i, 1)[0]
    const finished = flag(/\bdata-(?:escena-)?(?:finalizada|finished|closed|cerrada)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]) ??
      (/\bscene--?(?:finished|closed|finalizada|cerrada)\b/i.test(tag) ||
       /\b(?:title|aria-label)=["']Escena (?:cerrada|finalizada)["']/i.test(header) ? true : undefined)
    return { id, game, title, kind, pos, finished, desc: stripMeta(desc), meta: readMeta(desc), canEdit: chunk.includes(`data-scene="${id}"`) }
  }).filter((s) => s.id > 0)
}
