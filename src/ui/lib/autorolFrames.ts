export const SIZES: [string, string][] = [['ordenador', 'Ordenador'], ['TabletHorizontal', 'Tableta apaisada'], ['TabletVertical', 'Tableta vertical'], ['MovilHorizontal', 'Móvil apaisado'], ['MovilVertical', 'Móvil vertical']]
export type Field = 'ancho' | 'alto' | 'desplazamiento' | 'posicion'
/** Cada tamaño de pantalla guarda su distribución en campos propios; la de ordenador usa los nombres sin sufijo. */
export const field = (f: Field, size: string) => (size === 'ordenador' ? (f === 'posicion' ? 'posicionOrdenador' : f) : f + size)
export const flatten = (l: any[]): any[] => (l ?? []).flatMap(({ contenidos, ...f }) => [f, ...flatten(contenidos)])
/** Marcos dentro de `box`, en el orden que tienen en ese tamaño. */
export const inside = (l: any[], box: string | number, size: string) => l.filter((f) => String(f.contenedor || '') === String(box || '')).sort((a, b) => Number(a[field('posicion', size)]) - Number(b[field('posicion', size)]))
export function shift(l: any[], f: any, d: number, size: string) {
  const row = inside(l, f.contenedor, size), i = row.indexOf(f), j = i + d
  if (j < 0 || j >= row.length) return
  row.splice(j, 0, ...row.splice(i, 1))
  row.forEach((x, k) => { x[field('posicion', size)] = k + 1 })
}
/** Un marco no puede acabar dentro de sí mismo. */
export function boxes(l: any[], f: any) {
  const under = new Set([String(f.id)])
  for (let n = -1; n !== under.size;) { n = under.size; for (const x of l) if (under.has(String(x.contenedor))) under.add(String(x.id)) }
  return l.filter((x) => !under.has(String(x.id)))
}
export function height(v: string) {
  const t = v.trim().toLowerCase().replace('vh', '%')
  return !t || t === 'auto' ? '0' : /^\d+(px|%)$/.test(t) || t === '0' ? t : /^\d+$/.test(t) ? `${t}%` : null
}
export function blank(code: string, n: number) {
  const f: any = { id: `nuevo-${Date.now()}`, codigo: code, contenedor: '', escenaInicial: 0, escenaInicialTitulo: '[Sin asignar]', unico: 'N', posicion: n }
  for (const [s] of SIZES) { f[field('ancho', s)] = '12'; f[field('alto', s)] = '100%'; f[field('desplazamiento', s)] = 0; f[field('posicion', s)] = n }
  return f
}
