/** Reglas del combate que comparten la vista y el panel lateral. */

/** «7» fija la vida; «+3» y «-2» suman y restan. Nada si no se entiende. */
export function lifeEdit(input: string, now: number): number | null {
  const m = /^\s*([+\-−])?\s*(\d{1,6})\s*$/.exec(input)
  if (!m) return null
  return m[1] ? now + (m[1] === '+' ? 1 : -1) * Number(m[2]) : Number(m[2])
}
/** Como en la web: la vida actual puede superar el máximo y entonces lo arrastra; al bajar el máximo, baja la actual. */
export function life(now: number, max: number, field: 'now' | 'max', value: number): { now: number; max: number } {
  return field === 'now' ? { now: value, max: Math.max(max, value) } : { now: Math.min(now, value), max: value }
}
/** «2/3»: segundo turno de tres. Vacío si el estado no caduca. */
export function stateSpan(s: { turno_inicial?: any; turno_final?: any }, turn: number): string {
  const end = Number(s.turno_final), ini = Number(s.turno_inicial)
  if (!end) return ''
  const total = Math.max(end - ini + 1, 1)
  return `${Math.min(Math.max(turn - ini + 1, 1), total)}/${total}`
}
export const fighterName = (a: any) => (a.grupo_id && a.numero ? `${a.descripcion} ${a.numero}` : a.descripcion)

// La web ordena las cartas con estos valores; los huecos (1019, 509…) son suyos.
const SUITS = ['picas', 'corazones', 'diamantes', 'treboles'], SIGN = ['♠', '♥', '♦', '♣']
const RANKS: [string, string, number[]][] = [
  ['A', 'as', [1630, 1620, 1610, 1600]], ['K', 'k', [1530, 1520, 1510, 1500]], ['Q', 'q', [1430, 1420, 1410, 1400]], ['J', 'j', [1330, 1320, 1310, 1300]], ['10', '10', [1030, 1019, 1010, 1000]],
  ['9', '09', [930, 919, 910, 900]], ['8', '08', [830, 819, 810, 800]], ['7', '07', [730, 720, 710, 700]], ['6', '06', [630, 620, 610, 600]], ['5', '05', [530, 520, 509, 500]],
  ['4', '04', [430, 420, 409, 400]], ['3', '03', [330, 320, 310, 300]], ['2', '02', [229, 220, 210, 200]],
]
const IMG = '/static/barajas/imgs/'
export const CARDS: { value: number; name: string; img: string }[] = [
  { value: 9001, name: 'Joker rojo', img: `${IMG}joker_rojo.png` }, { value: 9000, name: 'Joker negro', img: `${IMG}joker_negro.png` },
  ...RANKS.flatMap(([l, f, v]) => v.map((value, i) => ({ value, name: `${l}${SIGN[i]}`, img: `${IMG}${SUITS[i]}_${f}.png` }))),
]
/** La carta de una iniciativa, si la hay: la web lo indica con una imagen en la descripción. */
export const initCard = (i: any) => (String(i.descripcion ?? '').includes('imgs/') ? CARDS.find((c) => c.value === Number(i.numero)) : undefined)
