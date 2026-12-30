/** Las cinco reacciones del foro, con el nombre que les da la web. */
export const REACTIONS = [
  { k: 'me_gusta', t: 'Me gusta', i: 'thumb' }, { k: 'me_encanta', t: 'Me encanta', i: 'heart' }, { k: 'dado', t: 'Dado', i: 'dice' }, { k: 'me_divierte', t: 'Me divierte', i: 'smile' }, { k: 'genial', t: 'Genial', i: 'star' },
] as const
/** Recuento tras cambiar mi reacción: solo se puede tener una por mensaje. */
export function recount(counts: Record<string, number>, from: string, to: string): Record<string, number> {
  const c = { ...counts }
  if (from === to) return c
  if (from) c[from] = Math.max(0, (Number(c[from]) || 0) - 1)
  if (to) c[to] = (Number(c[to]) || 0) + 1
  return c
}
