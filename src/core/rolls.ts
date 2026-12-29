/** Resultado de una tirada tal como lo da la web: `oculta` si se hizo en secreto, `es_director` si quien mira dirige. */
const parts = (t: any): any[] => (Array.isArray(t?.detalle?.resultados) ? t.detalle.resultados : [])

/** Quien mira no debe ver el resultado. */
export const veiled = (t: any): boolean => t?.fila?.oculta === true || t?.oculta === true || parts(t).some((r) => r?.oculta && !r.es_director)
/** Se tiró en secreto, aunque quien mira pueda verla. */
export const secretRoll = (t: any): boolean => veiled(t) || parts(t).some((r) => r?.oculta)

/** De una tirada que no se puede ver solo queda que existe y de quién es. */
export function veil(t: any): any {
  if (!veiled(t)) return t
  const only = (r: any) => ({ id: r?.id, nombre: r?.nombre ?? '', avatar: r?.avatar ?? '', oculta: true })
  if (!t.fila) return t.detalle || t.html !== undefined ? { fila: only(t) } : { ...only(t), usuario_id: t.usuario_id, grupo: t.grupo, fecha: t.fecha }
  return { fila: only(t.fila) }
}
export function veilMessage<T>(m: T): T {
  const out: any = m
  const fix = (k: string) => (Array.isArray(out[k]) && out[k].some(veiled) ? { [k]: out[k].map(veil) } : {})
  return { ...out, ...fix('tiradas'), ...fix('tiradas_antiguas') }
}
