const DAY = 86_400_000
const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto', style: 'narrow' })
const hm = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' })
const dm = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' })
const dmy = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' })
export const fullDate = (t: number) => new Intl.DateTimeFormat('es', { dateStyle: 'full', timeStyle: 'short' }).format(t)
export function when(v: number | string | null | undefined): string {
  if (!v) return ''
  const t = typeof v === 'number' ? v : Date.parse(v)
  if (!Number.isFinite(t)) return ''
  const d = Date.now() - t
  if (d < 60_000) return 'ahora'
  if (d < 3_600_000) return rtf.format(-Math.round(d / 60_000), 'minute')
  if (new Date(t).toDateString() === new Date().toDateString()) return hm.format(t)
  if (d < 7 * DAY) return rtf.format(-Math.max(1, Math.round(d / DAY)), 'day')
  return (new Date(t).getFullYear() === new Date().getFullYear() ? dm : dmy).format(t)
}
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Coincidencia aproximada: premia inicios de palabra y letras seguidas. 0 = no coincide. */
export function fuzzy(query: string, target: string): number {
  const q = fold(query).replace(/\s+/g, ' ').trim(), t = fold(target)
  if (!q) return 1
  const at = t.indexOf(q)
  if (at >= 0) return 1000 - at - t.length / 100 + (at === 0 || t[at - 1] === ' ' ? 200 : 0)
  let score = 0, i = -1, run = 0
  for (const c of q) {
    if (c === ' ') { run = 0; continue }
    const j = t.indexOf(c, i + 1)
    if (j < 0) return 0
    run = j === i + 1 ? run + 1 : 0
    score += 1 + run * 3 + (j === 0 || !/[a-z0-9]/.test(t[j - 1]) ? 6 : 0) - Math.min(3, (j - i) / 10)
    i = j
  }
  return Math.max(0.1, score)
}
export const debounce = <A extends any[]>(f: (...a: A) => void, ms: number) => {
  let t: any
  const g = (...a: A) => { clearTimeout(t); t = setTimeout(() => f(...a), ms) }
  g.cancel = () => clearTimeout(t)
  return g
}
export const mac = window.desktop?.platform === 'darwin'
export const mod = mac ? '⌘' : 'Ctrl'
