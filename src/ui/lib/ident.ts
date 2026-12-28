/** Color estable para algo que no tiene imagen: siempre el mismo para el mismo nombre o número. */
export function hue(v: string | number): number {
  let h = 7
  for (const c of String(v)) h = (h * 31 + c.codePointAt(0)!) % 9973
  return (h * 47) % 360
}
export const initials = (s: string) => s.replace(/\[[^\]]*\]/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 || /^\p{Lu}/u.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || s.trim().slice(0, 1).toUpperCase()
