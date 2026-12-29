/** Tiradas que cada cual guarda con nombre en su equipo. `game` 0 vale para todas las partidas. */
export interface SavedRoll { name: string; formula: string; motivo: string; hidden: boolean; game: number }

export const NAME_MAX = 40
export const sameRoll = (a: Pick<SavedRoll, 'name' | 'game'>, b: Pick<SavedRoll, 'name' | 'game'>) => a.game === b.game && a.name.toLocaleLowerCase('es') === b.name.toLocaleLowerCase('es')
/** Las de esta partida y las de todas. */
export const rollsFor = (l: SavedRoll[], game: number) => l.filter((x) => !x.game || x.game === game)
/** Guarda sin mover las demás de sitio. Con el mismo nombre sustituye; con `old`, cambia esa. */
export function putRoll(l: SavedRoll[], row: SavedRoll, old?: SavedRoll): SavedRoll[] {
  const at = l.findIndex((x) => sameRoll(x, old ?? row)), rest = l.map((x, i) => (i === at ? row : x)).filter((x, i) => i === at || !sameRoll(x, row))
  return at < 0 ? [...rest, row] : rest
}
export const dropRoll = (l: SavedRoll[], row: SavedRoll) => l.filter((x) => !sameRoll(x, row))
