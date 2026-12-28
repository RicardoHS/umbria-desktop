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
  return html.split(/(?=<div class="scene scene-type-)/).filter((c) => c.startsWith('<div class="scene ')).map((chunk, pos) => {
    const kind = (/scene-type-(\w+)/.exec(chunk)?.[1] ?? 'j').toUpperCase()
    const id = Number(/data-id="(\d+)"/.exec(chunk)?.[1])
    const title = plain(/<a\s+href="\/partidas\/escena\/[^>]*>([\s\S]*?)<\/a>/.exec(chunk)?.[1] ?? '')
    const raw = /<div class="scene__description">([\s\S]*)/.exec(chunk)?.[1] ?? ''
    const desc = untilClose(raw).trim().replace(/&(l|r)brace;/g, (_, c) => (c === 'l' ? '{' : '}'))
    // El texto libre de la descripción puede mencionar una escena cerrada.
    const tag = chunk.slice(0, chunk.indexOf('>'))
    const finished = flag(/\bdata-(?:finalizada|finished|closed)="([^"]+)"/i.exec(tag)?.[1]) ??
      (/\bscene--?(?:finished|closed|finalizada)\b/i.test(tag) ? true : undefined)
    return { id, game, title, kind, pos, finished, desc: stripMeta(desc), meta: readMeta(desc), canEdit: chunk.includes(`data-scene="${id}"`) }
  }).filter((s) => s.id > 0)
}
