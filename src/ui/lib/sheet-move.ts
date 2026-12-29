/** Textos del paso de personajes de un modelo de ficha a su nueva versión. */
export const count = (n: number, one: string, many: string) => `${Number(n || 0).toLocaleString('es')} ${Number(n) === 1 ? one : many}`
export const modelName = (m: any) => (m?.descripcion ? `«${m.descripcion}»${m.version ? `, versión ${m.version}` : ''}` : 'una ficha privada')
export function state(m: any): string {
  const other = modelName(m.otra), old = m.papel === 'antigua'
  if (m.estado === 'X') return 'Se está cancelando la migración. Los personajes vuelven a la ficha antigua en unos minutos.'
  if (m.estado === 'T') return old ? `Archivada: sus personajes pasaron a ${other}. No se puede cambiar, borrar ni duplicar, y se borrará cuando nadie la use.` : `Es la nueva versión de ${other}.`
  const left = `El plazo termina el ${m.limite}. ${!Number(m.pendientes) ? 'No falta ningún personaje' : Number(m.pendientes) === 1 ? 'Falta 1 personaje' : `Faltan ${count(m.pendientes, 'personaje', 'personajes')}`} por migrar.`
  return old ? `Migrando a ${other}. ${left} Esta ficha no se puede cambiar, borrar ni duplicar.` : `Nueva versión de ${other}. ${left} Puedes añadir y cambiar cosas, pero no borrar campos.`
}
export function reach(b: any): string {
  const s = `${Number(b.personajes) === 1 ? 'Se migrará' : 'Se migrarán'} ${count(b.personajes, 'personaje', 'personajes')} y ${count(b.partidas, 'partida activa pasará', 'partidas activas pasarán')} a usar la ficha nueva.`
  return b.excluidos ? `${s} No se ${Number(b.excluidos) === 1 ? 'migra' : 'migran'} ${count(b.excluidos, 'personaje', 'personajes')} de partidas ya cerradas.` : s
}
/** Plazo que le queda a un personaje. */
export const deadline = (m: any) => (m.dias === null || m.dias === undefined ? 'La ficha actual está archivada.' : m.dias > 1 ? `Quedan ${m.dias} días. El ${m.limite} la web la cambiará sola.` : m.dias === 1 ? 'Queda menos de un día. Después la web la cambiará sola.' : 'El plazo ha terminado. La web la cambiará en unos minutos.')
