const DAY = 86_400_000
const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto', style: 'narrow' })
const hm = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' })
const dm = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' })
const dmy = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' })
export const fullDate = (t: number) => new Intl.DateTimeFormat('es', { dateStyle: 'full', timeStyle: 'short' }).format(t)
/** Hora de un día reciente, para frases: «a las 12:31», «a la 1:05 del 29/12». */
export function clock(t: number, now = new Date()) {
  const d = new Date(t), h = `a ${d.getHours() === 1 ? 'la' : 'las'} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
  return d.toDateString() === now.toDateString() ? h : `${h} del ${d.getDate()}/${d.getMonth() + 1}`
}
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
export { fold, fuzzy, rankBy } from '../../core/search'
export const debounce = <A extends any[]>(f: (...a: A) => void, ms: number) => {
  let t: any, pending: A | undefined
  const flush = () => {
    clearTimeout(t)
    const args = pending
    pending = undefined
    if (args) return f(...args)
  }
  const g = (...a: A) => { clearTimeout(t); pending = a; t = setTimeout(flush, ms) }
  g.cancel = () => { clearTimeout(t); pending = undefined }
  g.flush = flush
  return g
}
export const mac = window.desktop?.platform === 'darwin'
export const mod = mac ? '⌘' : 'Ctrl'
