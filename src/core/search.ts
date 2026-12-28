export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const words = (s: string) => fold(s).match(/[\p{L}\p{N}]+/gu) ?? []
const tolerance = (word: string) => !/^\p{L}+$/u.test(word) || word.length < 4 || word.length > 32 ? 0 : word.length >= 8 ? 2 : 1

/** Distancia acotada con transposición de dos letras contiguas. */
export function distance(a: string, b: string, max: number) {
  if (a === b) return 0
  if (Math.abs(a.length - b.length) > max) return max + 1
  if (!a || !b) return Math.max(a.length, b.length)
  const n = b.length, far = max + 1
  let prev = Array.from({ length: n + 1 }, (_, j) => j), older = prev.slice(), row = prev.slice()
  for (let i = 1; i <= a.length; i++) {
    const low = Math.max(1, i - max), high = Math.min(n, i + max)
    row[low - 1] = low === 1 ? i : far
    if (high < n) row[high + 1] = far
    let best = far
    for (let j = low; j <= high; j++) {
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1]))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, older[j - 2] + 1)
      row[j] = v
      best = Math.min(best, v)
    }
    if (best > max) return far
    const tmp = older; older = prev; prev = row; row = tmp
  }
  return prev[n]
}

/** Puntuación para títulos y nombres. El contexto solo desempata coincidencias de calidad similar. */
export function fuzzy(query: string, title: string, approximate = true): number {
  const keys = words(query), tokens = words(title)
  if (!keys.length) return !query.trim() ? 1 : 0
  const q = keys.join(' '), t = tokens.join(' ')
  if (q === t) return 1500
  const cost = Math.min(42, (t.length - q.length) * 0.6)
  if (t.startsWith(q + ' ')) return 1340 - cost
  if ((' ' + t + ' ').includes(' ' + q + ' ')) return 1250 - cost
  if (t.startsWith(q)) return 1150 - cost
  if ((' ' + t).includes(' ' + q)) return 1090 - cost
  if (t.includes(q)) return 850 - cost
  if (!approximate) return 0
  if (keys.length === 1 && q.length >= 2 && tokens.map(w => w[0]).join('').startsWith(q)) return 805 - cost
  const used = new Set<number>()
  let total = 0, worst = 1000, last = -1
  for (const key of keys) {
    const max = tolerance(key)
    let score = 0, index = -1
    for (let i = 0; i < tokens.length; i++) {
      if (used.has(i)) continue
      const w = tokens[i]
      let n = w === key ? 1000 : w.startsWith(key) ? 920 : key.length > 2 && w.includes(key) ? 790 : 0
      if (!n && max) {
        const d = distance(key, w, max)
        if (d <= max) n = 780 - d * 120 + (w[0] === key[0] ? 18 : 0)
      }
      if (n > score) { score = n; index = i }
      if (n === 1000) break
    }
    if (!score) {
      // Abreviaturas como «tbrn» solo dentro de una palabra, nunca letras sueltas por toda una frase.
      if (keys.length === 1 && q.length >= 3 && /^\p{L}+$/u.test(q) && tokens.some(w => {
        if (w[0] !== q[0] || w.length > q.length * 2.5) return false
        let j = 0
        for (const c of w) if (c === q[j]) j++
        return j === q.length
      })) return 400 - cost
      return 0
    }
    total += score + (index > last ? 18 : 0)
    worst = Math.min(worst, score)
    last = index
    used.add(index)
  }
  return Math.round((total / keys.length + worst) * .5 - cost)
}

export function rankBy<T>(list: T[], query: string, name: (x: T) => string, detail?: (x: T) => string, boost?: (x: T) => number, approximate = true) {
  if (!query.trim()) return list
  return list.map(x => {
    const t = name(x), direct = fuzzy(query, t, approximate)
    const value = direct || (detail ? fuzzy(query, t + ' ' + detail(x), approximate) * .48 : 0)
    return { x, score: value ? value + Math.min(25, boost?.(x) ?? 0) : 0 }
  }).filter(r => r.score > 0).sort((a, b) => b.score - a.score).map(r => r.x)
}

/** El vocabulario procede del mismo índice de texto y solo contiene palabras de esta cuenta. */
export class Vocabulary {
  private buckets = new Map<number, string[]>()
  private recent = new Map<string, string[]>()
  constructor(terms: { term: string }[]) {
    for (const { term } of terms) {
      if (!/^\p{L}{3,34}$/u.test(term)) continue
      let bucket = this.buckets.get(term.length)
      if (!bucket) this.buckets.set(term.length, bucket = [])
      bucket.push(term)
    }
  }
  near(word: string) {
    const q = fold(word), known = this.recent.get(q)
    if (known) return known
    const max = tolerance(q), hits: { w: string; score: number }[] = []
    for (let n = q.length - max; n <= q.length + max; n++) for (const w of this.buckets.get(n) ?? []) {
      if (w.startsWith(q)) continue
      if (max === 1 && w[0] !== q[0] && w.at(-1) !== q.at(-1)) continue
      if (max === 2 && !w.includes(q.slice(0, 2)) && !w.includes(q.slice(3, 5)) && !w.includes(q.slice(-2))) continue
      const d = distance(q, w, max)
      if (d <= max) hits.push({ w, score: d * 10 + Math.abs(w.length - q.length) + Number(w[0] !== q[0]) })
    }
    const result = hits.sort((a, b) => a.score - b.score).slice(0, 8).map(x => x.w)
    if (this.recent.size >= 128) this.recent.clear()
    this.recent.set(q, result)
    return result
  }
}

/** Los únicos operadores se generan aquí. Las frases entre comillas siempre son literales. */
export function messageQuery(input: string) {
  const parts: { text: string; phrase: boolean }[] = []
  for (const m of input.matchAll(/"([^"]+)"|(\S+)/g)) {
    const tokens = (m[1] ?? m[2]).match(/[\p{L}\p{N}]+/gu)
    if (!tokens) continue
    if (m[1]) parts.push({ text: tokens.join(' '), phrase: true })
    else for (const text of tokens) parts.push({ text, phrase: false })
  }
  const exact = parts.map(x => '"' + x.text + '"').join(' ')
  const phrase = parts.length > 1 ? '"' + parts.map(x => x.text).join(' ') + '"' : exact
  const prefix = parts.map(x => '"' + x.text + (x.phrase ? '"' : '"*')).join(' ')
  const expand = (vocab: () => Vocabulary) => {
    if (parts.length > 8) return prefix
    const terms = parts.map(({ text, phrase }) => {
      if (phrase) return '"' + text + '"'
      const base = '"' + text + '"*'
      if (!tolerance(fold(text))) return base
      const variants = vocab().near(text)
      return variants.length ? '(' + [base, ...variants.map(w => '"' + w + '"')].join(' OR ') + ')' : base
    })
    return terms.some(t => t.startsWith('(')) ? terms.join(' AND ') : prefix
  }
  return { phrase, exact, prefix, expand }
}
