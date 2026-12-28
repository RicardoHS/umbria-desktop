import type { Scene } from '../../core/types'

export type Order = 'manual' | 'story' | 'activity'
export function byStatus(scenes: Scene[]) {
  return [
    { key: 'open', label: 'Abiertas', scenes: scenes.filter(s => s.finished === false) },
    { key: 'closed', label: 'Cerradas', scenes: scenes.filter(s => s.finished === true) },
    { key: 'unknown', label: 'Sin confirmar', scenes: scenes.filter(s => s.finished === undefined) },
  ]
}
export interface Chapter { name: string; scenes: Scene[] }

/**
 * manual: el orden que ha puesto el director en el servidor.
 * story: cronología de la ficción; sin fecha del director, se usa la del primer mensaje.
 * activity: lo último escrito arriba.
 */
export function arrange(scenes: Scene[], order: Order): Chapter[] {
  if (order === 'activity') return [{ name: '', scenes: [...scenes].sort((a, b) => (b.last ?? 0) - (a.last ?? 0) || a.pos - b.pos) }]
  let list = [...scenes].sort((a, b) => a.pos - b.pos)
  if (order === 'story') {
    const play = list.filter((s) => s.kind === 'J'), rest = list.filter((s) => s.kind !== 'J')
    // Una escena sin posición propia se coloca junto a sus vecinas en el tiempo real.
    const dated = play.filter((s) => s.meta.at !== undefined)
    const key = (s: Scene): number => {
      if (s.meta.at !== undefined) return s.meta.at
      const t = s.first ?? Infinity
      const prev = dated.filter((d) => (d.first ?? Infinity) <= t).sort((a, b) => (b.first ?? 0) - (a.first ?? 0))[0]
      return prev ? prev.meta.at! + 1e-6 : -Infinity
    }
    play.sort((a, b) => { const x = key(a), y = key(b); return (x === y ? 0 : x < y ? -1 : 1) || (a.first ?? Infinity) - (b.first ?? Infinity) || a.pos - b.pos })
    list = [...play, ...rest]
  }
  const out: Chapter[] = [], chapters = list.some((s) => s.kind === 'J' && s.meta.chapter)
  for (const s of list) {
    // Sin capítulo se deja sin rótulo solo si va al principio; después parecería parte del grupo anterior.
    const bare = chapters ? 'Sin capítulo' : out.length && out[0].name ? 'Juego' : ''
    const name = s.kind === 'J' ? s.meta.chapter || bare : ({ F: 'Fuera de juego', R: 'Reglamento', V: 'VIP' }[s.kind] ?? '')
    const last = out.at(-1)
    if (last && last.name === name) last.scenes.push(s)
    else out.push({ name, scenes: [s] })
  }
  return out
}
