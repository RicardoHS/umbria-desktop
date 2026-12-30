import { api } from './api'
import { rootId } from './play-annex'

/** Número de los anexos de una partida. No cambia nunca: se busca una vez y se recuerda. 0 si no se pueden ver. */
export async function annexRoot(game: number): Promise<number> {
  const key = `annexRoot:${game}`, known = await api.pref(key)
  if (known) return known
  const root = rootId(await api.html(`/partidas/jugar/${game}`, 86_400_000))
  if (root) api.setPref(key, root)
  return root
}
