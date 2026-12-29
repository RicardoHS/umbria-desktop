import { abs } from './sanitize'

/** Imágenes de fondo de un modelo de ficha: del modelo entero, de una página o de un grupo. */
export type Place = 'modelo' | 'pagina' | 'grupo'
export const MAX = 3 * 2 ** 20
export const bgKey = (place: Place, id: unknown) => (place === 'modelo' ? 'fondo' : `fondo_${place}_${String(id).replace(/[^a-zA-Z0-9_-]/g, '_')}`)

const pct = (v: unknown, d: number) => { const x = v === null || v === undefined || v === '' ? NaN : Number(v); return Number.isFinite(x) ? Math.min(100, Math.max(0, x)) : d }
/** Cuánto se ve la imagen, de 0 a 100. La web guarda lo contrario: cuánto se tapa. */
export const visible = (t: any) => pct(t.fondoOpacidad, 100 - pct(t.fondoIntensidad, 65))
export const hasBg = (t: any) => !t.eliminarFondo && !!(t.fondoArchivo || t.fondo)

export function applyBg(t: any, shown: number, key?: string) {
  const o = pct(shown, 35)
  Object.assign(t, { fondoOpacidad: o, fondoOpacidadPendiente: o, fondoIntensidad: 100 - o, fondoIntensidadPendiente: 100 - o, aplicarFondoIntensidad: true, previsualizarFondoOpacidad: true, eliminarFondo: false, ...(key && { fondoArchivo: key }) })
}
export const dropBg = (t: any) => Object.assign(t, { fondoArchivo: null, eliminarFondo: true, aplicarFondoIntensidad: false })

export const targets = (m: any): { t: any; key: string }[] => [
  { t: m, key: bgKey('modelo', 0) }, ...m.paginas.flatMap((p: any) => [{ t: p, key: bgKey('pagina', p.id) }, ...(p.grupos ?? []).map((g: any) => ({ t: g, key: bgKey('grupo', g.id) }))]),
]
/** Los archivos elegidos no se guardan con el borrador: al recuperarlo hay que volver a elegirlos. */
export function loseFiles(m: any): number {
  const l = targets(m).filter(({ t }) => t.fondoArchivo)
  for (const { t } of l) { t.fondoArchivo = null; if (!t.fondo) t.aplicarFondoIntensidad = false }
  return l.length
}

/** El velo es del color del tema. En oscuro tapa más: casi todos los fondos son claros y el texto no se leería. */
export function bgStyle(t: any, preview = ''): Record<string, string> {
  const own = preview || (t && !t.eliminarFondo ? abs(t.fondoOriginal || t.fondo) : '')
  if (!/^(https|blob):/.test(own)) return {}
  // Sin el original, la imagen ya viene aclarada de la web.
  const veil = 100 - visible(t), light = !preview && t.fondoProcesado && !t.fondoOriginal ? 0 : veil, mix = (x: number) => `color-mix(in srgb, var(--main) ${x}%, transparent)`, color = `light-dark(${mix(light)}, ${mix(Math.max(80, veil))})`
  return { backgroundImage: `linear-gradient(${color}, ${color}), url(${JSON.stringify(own)})`, backgroundSize: '100% 100%, 100% auto', backgroundRepeat: `no-repeat, ${t.mosaico === false ? 'no-repeat' : 'repeat-y'}`, backgroundPosition: 'top center' }
}
