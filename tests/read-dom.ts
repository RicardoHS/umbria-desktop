/** DOM mínimo para probar los extractores sin navegador: solo lo que usan. Las páginas reales se comprueban en la aplicación. */
const VOID = new Set('area base br col embed hr img input link meta source track wbr'.split(' ')), BLOCK = new Set('address article aside blockquote details div dl fieldset footer form h1 h2 h3 h4 h5 h6 header hr main nav ol p pre section table ul'.split(' '))
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', middot: '·', laquo: '«', raquo: '»', hellip: '…', iacute: 'í', aacute: 'á', ntilde: 'ñ' }
const dec = (s: string) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(/x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m)))
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

class Node_ {
  parent: El | null = null
  remove() { if (this.parent) { this.parent.nodes = this.parent.nodes.filter((n) => n !== this); this.parent = null } }
  replaceWith(o: Node_) { const p = this.parent!; o.remove(); p.nodes[p.nodes.indexOf(this)] = o; o.parent = p; this.parent = null }
}
class Txt extends Node_ { constructor(public data: string) { super() } get textContent() { return this.data } get html() { return esc(this.data) } }
interface Simple { tag?: string; tests: ((e: El) => boolean)[] }
function simple(s: string): Simple {
  const out: Simple = { tests: [] }
  for (const [t] of s.matchAll(/\[[^\]]+\]|[.#]?[\w-]+|\*/g)) {
    if (t[0] === '.') out.tests.push((e) => e.cls.includes(t.slice(1)))
    else if (t[0] === '#') out.tests.push((e) => e.attrs.id === t.slice(1))
    else if (t[0] === '[') { const m = /^\[([\w-]+)(?:(\$?=)"([^"]*)")?\]$/.exec(t)!; out.tests.push((e) => { const v = e.attrs[m[1]]; return v !== undefined && (!m[2] || (m[2] === '=' ? v === m[3] : v.endsWith(m[3]))) }) }
    else if (t !== '*') out.tag = t
  }
  return out
}
const fits = (e: El, s: Simple) => (!s.tag || e.tag === s.tag) && s.tests.every((f) => f(e))
class El extends Node_ {
  nodes: Node_[] = []
  constructor(public tag: string, public attrs: Record<string, string> = {}, public ownerDocument: any = null) { super() }
  get cls() { return (this.attrs.class ?? '').split(/\s+/) }
  get children() { return this.nodes.filter((n): n is El => n instanceof El) }
  get parentElement() { return this.parent }
  get textContent(): string { return this.nodes.map((n) => (n as any).textContent).join('') }
  get innerHTML(): string { return this.nodes.map((n) => (n as any).html).join('') }
  get html(): string { return `<${this.tag}${Object.entries(this.attrs).map(([k, v]) => ` ${k}="${v.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`).join('')}>${VOID.has(this.tag) ? '' : `${this.innerHTML}</${this.tag}>`}` }
  getAttribute(k: string) { return this.attrs[k] ?? null }
  setAttribute(k: string, v: string) { this.attrs[k] = v }
  removeAttribute(k: string) { delete this.attrs[k] }
  contains(o: El | null) { for (let x = o; x; x = x.parent) if (x === this) return true; return false }
  matches(q: string) {
    return q.split(',').some((one) => {
      const parts = one.trim().split(/\s+(?![^[]*\])/).map(simple)
      if (!fits(this, parts.at(-1)!)) return false
      let up = this.parent
      for (let i = parts.length - 2; i >= 0; i--) { while (up && !fits(up, parts[i])) up = up.parent; if (!up) return false; up = up.parent }
      return true
    })
  }
  querySelectorAll(q: string): El[] { return this.children.flatMap((c) => [...(c.matches(q) ? [c] : []), ...c.querySelectorAll(q)]) }
  querySelector(q: string) { return this.querySelectorAll(q)[0] ?? null }
  add(n: Node_) { n.parent = this; this.nodes.push(n) }
}
export class DOMParser {
  parseFromString(src: string) {
    const root = new El('html'), d: any = { createElement: (t: string) => new El(t, {}, d), querySelector: (q: string) => root.querySelector(q), querySelectorAll: (q: string) => root.querySelectorAll(q) }
    const body = new El('body', {}, d)
    root.add(body); d.body = body
    let at = body
    const shut = (t: string) => { let x: El | null = at; while (x && x !== body && x.tag !== t) x = x.parent; if (x && x !== body) at = x.parent!; else if (t === 'p') at.add(new El('p', {}, d)) }
    for (const m of src.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<\/([\w:-]+)\s*>|<([a-z][\w:-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|[^<]+|</gi)) {
      if (m[1]) shut(m[1].toLowerCase())
      else if (m[2]) {
        const tag = m[2].toLowerCase(), attrs: Record<string, string> = {}
        for (const a of m[3].matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[a[1].toLowerCase()] = dec(a[2] ?? a[3] ?? a[4] ?? '')
        if (BLOCK.has(tag)) { let x: El | null = at; while (x && x !== body && x.tag !== 'p' && !BLOCK.has(x.tag)) x = x.parent; if (x?.tag === 'p') shut('p') }
        const e = new El(tag, attrs, d)
        at.add(e)
        if (!VOID.has(tag)) at = e
      } else at.add(new Txt(dec(m[0])))
    }
    return d
  }
}
