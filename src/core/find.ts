import { fold } from './search'

/** Lo que se busca y lo que se lee, sin tildes, mayúsculas ni espacios repetidos. */
export const flatten = (s: string) => fold(s).replace(/\s+/g, ' ')

/** Dónde está cada coincidencia, en posiciones del texto original. */
export function spots(text: string, q: string): [number, number][] {
  const want = flatten(q).trim(), found: [number, number][] = []
  if (!want) return found
  let flat = ''
  const from: number[] = []
  for (let i = 0; i < text.length; i++) {
    let c = fold(text[i])
    if (/^\s$/.test(c)) c = flat.endsWith(' ') ? '' : ' '
    for (let j = 0; j < c.length; j++) from.push(i)
    flat += c
  }
  for (let i = flat.indexOf(want); i >= 0; i = flat.indexOf(want, i + want.length)) found.push([from[i], from[i + want.length - 1] + 1])
  return found
}
