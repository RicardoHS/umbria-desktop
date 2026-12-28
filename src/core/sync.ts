/** Una nota, un borrador o una entrada de la enciclopedia, con la hora de su último cambio. Lo borrado también viaja. */
export interface SyncItem { type: 'note' | 'draft' | 'wiki'; id: string; updated: number; deleted?: boolean; data: any; game?: number }

const key = (x: SyncItem) => `${x.type}|${x.id}`
/** Lo de fuera que hay que aplicar aquí. Gana lo último que se escribió; a igual hora no se toca nada. */
export function merge(mine: SyncItem[], theirs: SyncItem[]): SyncItem[] {
  const have = new Map(mine.map((x) => [key(x), x])), best = new Map<string, SyncItem>()
  for (const x of theirs) {
    if (!x || !['note', 'draft', 'wiki'].includes(x.type) || typeof x.id !== 'string' || !Number.isFinite(x.updated)) continue
    const old = best.get(key(x)) ?? have.get(key(x))
    // Un borrado de algo que aquí no existe no aporta nada.
    if (!old ? !x.deleted : x.updated > old.updated) best.set(key(x), x)
  }
  return [...best.values()]
}
/** Los rastros de borrado solo hacen falta un tiempo: pasado medio año, ningún equipo debería seguir sin enterarse. */
export const prune = (l: SyncItem[], now = Date.now()) => l.filter((x) => !x.deleted || now - x.updated < 180 * 86_400_000)
