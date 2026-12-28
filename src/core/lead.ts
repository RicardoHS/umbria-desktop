import { plain } from './html'
import type { Msg } from './types'

const ASK = /\b(tirad(a|as|me)|tirar|tirad|tira|tire|haz una tirada|hac[eé]d(me)? una tirada|chequeo|lanza(d|r)? (un|una|dos|tres|\d))\b/i
export interface Missing { scene: number; msg: number; when: number; asked: string; names: string[] }
/**
 * Tiradas que parecen pendientes en una escena: alguien que no es personaje jugador pide tirar y un destinatario no ha tirado después.
 * Es una suposición a partir del texto, y así se enseña.
 */
export function missingRolls(scene: number, msgs: Msg[], players: Set<number>): Missing[] {
  const out: Missing[] = []
  msgs.forEach((m, i) => {
    if (players.has(m.emisor.id_personaje ?? 0) || m.gm_only) return
    const text = plain(m.texto) + ' ' + plain(m.notas ?? '')
    if (!ASK.test(text)) return
    const later = msgs.slice(i + 1), rolled = new Set(later.filter((x) => x.tiradas?.length).map((x) => x.emisor.id_personaje))
    const names = m.destinatarios.filter((d) => players.has(d.id) && !rolled.has(d.id)).map((d) => d.nombre)
    // Se queda con la petición más reciente a cada uno.
    if (names.length) out.push({ scene, msg: m.id, when: m.fecha * 1000, asked: around(text), names })
  })
  const seen = new Set<string>()
  return out.reverse().map((x) => ({ ...x, names: x.names.filter((n) => !seen.has(n) && !!seen.add(n)) })).filter((x) => x.names.length)
}
function around(t: string) { const i = t.search(ASK); return `${i > 60 ? '…' : ''}${t.slice(Math.max(0, i - 60), i + 90)}${t.length > i + 90 ? '…' : ''}` }
