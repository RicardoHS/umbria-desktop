import type { Msg, PageData } from '../../core/types'

export type Position = { page: number; index: number; fraction: number; id?: number }
export type Step = Position & { ordinal: number; message: Msg }
export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))

/** Índice disperso. Nunca se genera una fila por mensaje de las páginas que faltan. */
export function sceneMap(pages: PageData[]) {
  const end = pages.at(-1)
  const count = Math.max(1, end?.pages || 1)
  const total = Math.max(1, end?.total || end?.messages.length || 1)
  // Una escena suele abrirse por la última página, que puede estar a medias.
  const full = pages.find((x) => x.page < count && x.messages.length)
  const size = end?.perPage || full?.messages.length || (count > 1 && end?.page === count
    ? Math.max(1, Math.round((total - end.messages.length) / (count - 1)))
    : Math.ceil(total / count))
  const steps: Step[] = []
  const byOrdinal = new Map<number, Step>()
  const byId = new Map<number, Step>()
  for (const p of pages) p.messages.forEach((message, index) => {
    const ordinal = (p.page - 1) * size + index
    const step = { page: p.page, index, fraction: 0, id: message.id, ordinal, message }
    steps.push(step)
    byOrdinal.set(ordinal, step)
    byId.set(message.id, step)
  })
  function target(value: number): Position {
    const n = clamp(value) * total
    const ordinal = Math.min(total - 1, Math.floor(n))
    const page = Math.min(count, Math.floor(ordinal / size) + 1)
    return { page, index: ordinal - (page - 1) * size, fraction: n - ordinal, id: byOrdinal.get(ordinal)?.id }
  }
  function position(point: Position) {
    const ordinal = byId.get(point.id ?? -1)?.ordinal ?? (point.page - 1) * size + point.index
    return clamp((ordinal + point.fraction) / total)
  }
  return { count, size, total, steps, byOrdinal, byId, target, position }
}
export type SceneMap = ReturnType<typeof sceneMap>

/** Localiza la línea de lectura con unas pocas mediciones del DOM, incluso en escenas largas. */
export function locate(steps: Step[], y: number, measure: (id: number) => { top: number; bottom: number } | undefined): Position | undefined {
  let lo = 0, hi = steps.length - 1
  if (hi < 0) return
  while (lo < hi) {
    const mid = (lo + hi) >>> 1, rect = measure(steps[mid].message.id)
    if (!rect) return
    if (rect.bottom <= y) lo = mid + 1
    else hi = mid
  }
  const { page, index, message } = steps[lo], rect = measure(message.id)
  if (rect) return { page, index, id: message.id, fraction: clamp((y - rect.top) / Math.max(1, rect.bottom - rect.top)) }
}

/** Agrupa los trazos por color y altura. La cantidad de detalle depende de los píxeles disponibles. */
export function outlines(map: SceneMap, height: number, authors: boolean) {
  const paths = new Map<number, string>()
  const unit = height / map.total
  let previous = -2
  for (const { ordinal, message } of map.steps) {
    const y = Math.floor(ordinal * unit)
    if (y <= previous + 1) continue
    previous = y
    const name = message.emisor?.nombre ?? ''
    let color = 0
    if (authors) for (const ch of name) color = (color * 31 + ch.charCodeAt(0)) % 5
    const length = message.texto?.length || 0
    let d = `M4 ${y + 1}h${Math.min(35, 10 + name.length * 1.6)}`
    const rows = Math.min(7, Math.ceil(length / 85), Math.floor((unit - 3) / 3))
    for (let i = 1; i <= rows; i++) d += `M6 ${y + 1 + i * 3}h${i === rows ? 10 + (length % 31) : 40}`
    paths.set(color, (paths.get(color) ?? '') + d)
  }
  return [...paths].map(([color, d]) => ({ color, d }))
}
