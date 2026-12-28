/** Fórmulas de dados de Umbría: `2d6+1d8+(3)[>=15,exp]`. Aquí se componen, se leen y se prueban sin preguntar al servidor. */

export type Term = { kind: 'die'; count: number; faces: string; op: '+' | '-' | ',' } | { kind: 'custom'; count: number; values: string[]; op: '+' | '-' | ',' } | { kind: 'card'; count: number; op: ',' } | { kind: 'text'; text: string; op: '+' | '-' | '*' | '/' | ',' }
export interface Mod { code: string; args: string[]; raw?: string }
export interface Roll { terms: Term[]; mod: string; cmp: string; goal: string; mods: Mod[] }

type Arg = { options: [string, string][] } | { number: true; label?: string }
const CMP: [string, string][] = [['>=', 'mayor o igual que'], ['>', 'mayor que'], ['<=', 'menor o igual que'], ['<', 'menor que']]
/** Las operaciones que entiende la web, con su misma ayuda. El orden en que se ponen cambia el resultado. */
export const MODS: { code: string; title: string; help: string; args: Arg[]; def: string[] }[] = [
  { code: 'con', title: 'Contar éxitos', help: 'Cuenta cuántos dados cumplen la condición.', args: [{ options: CMP }, { number: true }], def: ['>=', '4'] },
  { code: 'exp', title: 'Explotar', help: 'Un dado se vuelve a tirar si saca su valor máximo.', args: [], def: [] },
  { code: 'des', title: 'Descartar', help: 'Aparta dados según su posición. Ordena antes para quedarte con los mejores o los peores.', args: [{ number: true, label: 'dados' }, { options: [['-', 'por la izquierda'], ['+', 'por la derecha']] }], def: ['1', '-'] },
  { code: 'ord', title: 'Ordenar', help: 'Ordena los dados antes de las operaciones siguientes.', args: [{ options: [['+', 'de menor a mayor'], ['-', 'de mayor a menor']] }], def: ['+'] },
  { code: 'sum', title: 'Sumar', help: 'Suma solo los dados que cumplan la condición.', args: [{ options: CMP }, { number: true }], def: ['>=', '4'] },
  { code: 'res', title: 'Restar', help: 'Resta los dados que cumplan la condición.', args: [{ options: CMP }, { number: true }], def: ['<=', '1'] },
  { code: 'aum', title: 'Aumentos', help: 'Divide el resultado por un número: cada porción entera cuenta como un aumento.', args: [{ options: CMP }, { number: true }], def: ['>=', '4'] },
  { code: 'dif', title: 'Diferencia', help: 'Calcula la diferencia entre el resultado y la dificultad.', args: [], def: [] },
  { code: 'gua', title: 'Quedarse con una', help: 'Entre varias tiradas separadas por comas, guarda una.', args: [{ options: [['+', 'la mayor'], ['-', 'la menor']] }], def: ['+'] },
  { code: 'dup', title: 'Duplicados', help: 'Cuenta o elimina los resultados repetidos.', args: [{ options: [['+', 'contar'], ['-', 'dejar uno'], ['--', 'quitar todos']] }], def: ['+'] },
  { code: 'pos', title: 'Posición', help: 'Compara el dado que ocupa una posición concreta.', args: [{ number: true, label: 'posición' }, { options: CMP }, { number: true }], def: ['1', '>=', '4'] },
  { code: 'col', title: 'Colorear', help: 'Colorea el dado de una posición para distinguirlo.', args: [{ number: true, label: 'posición' }], def: ['1'] },
]
/** Lo más pedido, con un nombre que se entiende. */
export const PRESETS: [string, string][] = [
  ['Ventaja', '2d20[ord+,des1-]'], ['Desventaja', '2d20[ord-,des1-]'], ['4d6, tres mejores', '4d6[ord+,des1-]'], ['Reserva de éxitos', '5d10[con>=8]'], ['Dados que explotan', '1d6[exp]'], ['Fudge', '4d{-1|0|1}'],
]
export const empty = (): Roll => ({ terms: [], mod: '', cmp: '', goal: '', mods: [] })

const inner = (m: Mod) => m.raw ?? m.code + m.args.join('')
const one = (t: Term) => (t.kind === 'die' ? `${t.count}d${t.faces}` : t.kind === 'custom' ? `${t.count}d{${t.values.join('|')}}` : t.kind === 'card' ? (t.count === 1 ? 'carta' : `${t.count} cartas`) : t.text)

/** Separa por comas (u otros signos) sin partir lo que va entre paréntesis o llaves. */
export function split(s: string, sep = ','): string[] {
  const out: string[] = []
  let a = 0, b = 0, p = 0
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c === '{') b++; else if (c === '}') b--; else if (!b && c === '(') p++; else if (!b && c === ')') p--
    else if (!b && !p && sep.includes(c)) { out.push(s.slice(a, i)); a = i + 1 }
  }
  return [...out, s.slice(a)]
}
export function formula(r: Roll): string {
  let base = r.terms.map((t, i) => (i ? (t.kind === 'card' || r.terms[i - 1].kind === 'card' ? ', ' : t.op) : t.op === '-' ? '-' : '') + one(t)).join('')
  const mod = r.mod.trim(), dice = r.terms.some((t) => t.kind !== 'card')
  if (!base) return ''
  // Con varias tiradas separadas por comas, el modificador va en cada una, salvo en las cartas.
  if (mod && mod !== '0') base = split(base).map((x) => x.trim()).map((x) => (/^(carta|\d+ cartas)$/i.test(x) ? x : /^[+-]?\d+$/.test(mod) ? `${x}${/^[+-]/.test(mod) ? '' : '+'}${mod}` : `${x}+(${mod})`)).join(', ')
  const ops = dice ? [...(r.cmp && r.goal.trim() ? [r.cmp + r.goal.trim()] : []), ...r.mods.map(inner)] : []
  return base + (ops.length ? `[${ops.join(',')}]` : '')
}
function readMod(s: string): Mod {
  const m = MODS.find((x) => s.startsWith(x.code))
  if (!m) return { code: s, args: [], raw: s }
  const rest = s.slice(m.code.length), num = '(-?[\\w.{}]+)', cmp = '(>=|<=|>|<)'
  const re = { con: `${cmp}${num}`, sum: `${cmp}${num}`, res: `${cmp}${num}`, aum: `${cmp}${num}`, des: '(\\d+)([+-])', ord: '([+-])', gua: '([+-])', dup: '(--|[+-])', pos: `(\\w+?)${cmp}${num}`, col: '(\\d+)', exp: '', dif: '' }[m.code]!
  const x = new RegExp(`^${re}$`).exec(rest)
  return x ? { code: m.code, args: x.slice(1) } : { code: m.code, args: [], raw: s }
}
/** Lee una fórmula escrita a mano. Lo que no reconoce lo conserva tal cual, nunca lo pierde. */
export function parse(src: string): Roll {
  const r = empty()
  let s = src.trim(), ops: string[] = []
  const b = /^(.*?)\[(.*)\]$/s.exec(s)
  if (b && !b[1].includes('{{')) { s = b[1]; ops = split(b[2]).map((x) => x.trim()).filter(Boolean) }
  let op: any = '+', from = 0, p = 0, k = 0
  const push = (x: string) => {
    x = x.trim()
    if (!x) return
    let m: any
    if ((m = /^(\d*)d(\d+)$/i.exec(x))) r.terms.push({ kind: 'die', count: Number(m[1] || 1), faces: m[2], op })
    else if ((m = /^(\d*)d\{([^{}]*)\}$/i.exec(x))) r.terms.push({ kind: 'custom', count: Number(m[1] || 1), values: m[2].split('|'), op })
    else if ((m = /^(\d*)\s*cartas?$/i.exec(x))) r.terms.push({ kind: 'card', count: Number(m[1] || 1), op: ',' })
    else r.terms.push({ kind: 'text', text: x, op })
  }
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c === '{') k++; else if (c === '}') k--; else if (!k && c === '(') p++; else if (!k && c === ')') p--
    else if (!k && !p && '+-*/,'.includes(c)) { if (s.slice(from, i).trim()) push(s.slice(from, i)); op = c; from = i + 1 }
  }
  push(s.slice(from))
  // Un único número al final es el modificador.
  const z = r.terms.at(-1)
  if (r.terms.length > 1 && z?.kind === 'text' && /^\(?-?\d+\)?$/.test(z.text) && (z.op === '+' || z.op === '-') && !r.terms.some((t) => t.op === ',')) { r.terms.pop(); r.mod = (z.op === '-' ? '-' : '') + z.text.replace(/[()]/g, '') }
  for (const o of ops) { const m = /^(>=|<=|>|<|=)(.+)$/.exec(o); if (m && !r.cmp) { r.cmp = m[1]; r.goal = m[2] } else r.mods.push(readMod(o)) }
  return r
}
/** Avisa de lo que el servidor rechazaría. Cadena vacía si está bien. */
export function problem(r: Roll): string {
  if (!r.terms.length) return 'Añade algún dado.'
  const n = r.terms.reduce((a, t) => a + ('count' in t ? t.count : 0), 0)
  if (r.terms.some((t) => 'count' in t && (!Number.isInteger(t.count) || t.count < 1))) return 'La cantidad de dados tiene que ser 1 o más.'
  if (n > 500) return 'Son demasiados dados.'
  if (r.terms.some((t) => t.kind === 'die' && !(Number(t.faces) > 0))) return 'Falta el número de caras de un dado.'
  if (r.terms.some((t) => t.kind === 'custom' && t.values.filter((v) => v.trim()).length < 2)) return 'Un dado especial necesita al menos dos caras.'
  if (r.cmp && !r.goal.trim()) return 'Falta la dificultad.'
  if (r.mods.some((m) => !m.raw && m.args.some((a) => !String(a).trim()))) return 'Falta un número en una operación.'
  return ''
}

const test = (v: number, c: string, n: number) => (c === '>=' ? v >= n : c === '>' ? v > n : c === '<=' ? v <= n : c === '<' ? v < n : v === n)
export interface Sample { dice: { value: string; off: boolean }[]; total: string; exact: boolean }
/**
 * Tirada de ejemplo en el propio equipo, solo para hacerse una idea. `exact` es falso si hay algo
 * que solo sabe calcular la web (campos de la ficha, cartas, varias tiradas a la vez…).
 */
export function sample(r: Roll, rnd: () => number = Math.random): Sample {
  let exact = !r.terms.some((t) => t.kind === 'card' || t.kind === 'text' || t.op === ',') && !!r.terms.length && /^[+-]?\d*$/.test(r.mod.trim())
  const known = ['con', 'exp', 'des', 'ord', 'sum', 'dif', 'col'], explode = r.mods.some((m) => m.code === 'exp')
  if (r.mods.some((m) => m.raw || !known.includes(m.code))) exact = false
  let dice: { v: number; s: string; sign: number; off: boolean }[] = []
  for (const t of r.terms) {
    const sign = t.op === '-' ? -1 : 1
    if (t.kind === 'die') for (let i = 0; i < Math.min(t.count, 100); i++) { const f = Number(t.faces); for (let g = 0; g < 20; g++) { const v = 1 + Math.floor(rnd() * f); dice.push({ v, s: String(v), sign, off: false }); if (!explode || v !== f || f < 2) break } }
    if (t.kind === 'custom') for (let i = 0; i < Math.min(t.count, 100); i++) { const s = t.values[Math.floor(rnd() * t.values.length)] ?? '', v = Number(s); if (!s.trim() || !Number.isFinite(v)) exact = false; dice.push({ v: v || 0, s, sign, off: false }) }
  }
  let count: number | null = null
  for (const m of r.mods) {
    if (m.raw) continue
    const live = dice.filter((d) => !d.off), [a, b] = m.args
    if (m.code === 'ord') dice = [...dice].sort((x, y) => (a === '-' ? y.v - x.v : x.v - y.v))
    if (m.code === 'des') (b === '-' ? live.slice(0, Number(a)) : live.slice(Math.max(0, live.length - Number(a)))).forEach((d) => { d.off = true })
    if (m.code === 'con') count = (count ?? 0) + live.filter((d) => test(d.v, a, Number(b))).length
    if (m.code === 'sum') live.forEach((d) => { if (!test(d.v, a, Number(b))) d.off = true })
  }
  const total = dice.reduce((s, d) => s + (d.off ? 0 : d.v * d.sign), 0) + (Number(r.mod) || 0)
  let out = count === null ? String(total) : `${count} ${count === 1 ? 'éxito' : 'éxitos'}`
  if (r.cmp && /^-?\d+$/.test(r.goal.trim())) { const g = Number(r.goal); out += `${test(total, r.cmp, g) ? ' · superada' : ' · fallada'}${r.mods.some((m) => m.code === 'dif') ? ` por ${Math.abs(total - g)}` : ''}` }
  return { dice: dice.map((d) => ({ value: d.s, off: d.off })), total: out, exact }
}
/** Una tirada calculada por la web, lista para enseñar. */
export function served(t: any): { total: string; note: string; card: string; dice: { value: string; off: boolean }[] } {
  if (t.cartas) return { total: '', note: t.resultado_formateado ?? '', card: String(t.resultado ?? ''), dice: [] }
  const part = /\[[^\]]*(con|sum|res|pos)/.test(t.texto ?? '') && t.resultado !== t.total
  return { total: String(part ? t.resultado : t.total ?? '?'), card: '', dice: (t.dados ?? []).map((d: any) => ({ value: String(d.resultado), off: !!d.disabled })),
    note: [part ? `suma ${t.total}` : '', t.resultado_formateado ?? '', t.exito == null || t.exito === false || t.resultado_formateado ? '' : t.exito ? 'superada' : 'fallada'].filter(Boolean).join(' · ') }
}
